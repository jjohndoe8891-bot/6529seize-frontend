import { act, render, screen, waitFor } from "@testing-library/react";
import { createConfig, http, WagmiContext, type Config } from "wagmi";
import { connect, disconnect, getAccount } from "wagmi/actions";
import { mainnet } from "wagmi/chains";
import { mock } from "wagmi/connectors";
import type { Hex } from "viem";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import ProxyTdhGrantEntry from "@/components/user/proxy-tdh/ProxyTdhGrantEntry";
import { useProxyTdhSigner } from "@/components/user/proxy-tdh/useProxyTdhSigner";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

const OWN: Hex = "0xaaaa000000000000000000000000000000000001";
const OTHER: Hex = "0xbbbb000000000000000000000000000000000009";
const mockProfile = { primary_wallet: OWN, wallets: [{ wallet: OWN }] };
const mockAuth = {
  connectedProfile: mockProfile,
  activeProfileProxy: null,
  fetchingProfile: false,
};
jest.mock("@/components/auth/authContext", () => ({
  useAuth: () => mockAuth,
}));

function Probe() {
  const { wallet, stop } = useProxyTdhSigner();
  return <output>{wallet ?? stop ?? "none"}</output>;
}

const own = mock({ accounts: [OWN] });
const other = mock({ accounts: [OTHER] });
const newConfig = (): Config =>
  createConfig({
    chains: [mainnet],
    connectors: [own, other],
    transports: { [mainnet.id]: http("http://127.0.0.1:1") },
    multiInjectedProviderDiscovery: false,
    storage: null,
  });
const connectTo = (config: Config, index: number) =>
  act(async () => {
    if (getAccount(config).isConnected) await disconnect(config);
    await connect(config, { connector: config.connectors[index]! });
  });
const mount = (config: Config | undefined, ui: React.ReactNode) =>
  render(<WagmiContext.Provider value={config}>{ui}</WagmiContext.Provider>);
const shown = () => screen.getByRole("status").textContent;

beforeEach(() =>
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test/",
  })
);
afterEach(() => setTestPublicEnv({}));

it("control: reads the wallet that is connected before the page opens", async () => {
  const config = newConfig();
  await connectTo(config, 0);
  mount(config, <Probe />);
  expect(shown()).toBe(OWN);
});

it("follows a wallet that connects while the page is open", async () => {
  const config = newConfig();
  mount(config, <Probe />);
  expect(shown()).toBe("no-wallet");
  await connectTo(config, 0);
  expect(getAccount(config).address?.toLowerCase()).toBe(OWN);
  expect(shown()).toBe(OWN);
});

it("stops at once after a switch to an unrelated wallet", async () => {
  const config = newConfig();
  await connectTo(config, 0);
  mount(config, <Probe />);
  await connectTo(config, 1);
  expect(getAccount(config).address?.toLowerCase()).toBe(OTHER);
  expect(shown()).toBe("other-wallet");
});

it("stops at once after the wallet disconnects", async () => {
  const config = newConfig();
  await connectTo(config, 0);
  mount(config, <Probe />);
  await act(async () => {
    await disconnect(config);
  });
  expect(getAccount(config).address).toBeUndefined();
  expect(shown()).toBe("no-wallet");
});

it("works without a wagmi provider", () => {
  mount(undefined, <Probe />);
  expect(shown()).toBe("no-wallet");
});

it("shows nothing when the chain feature is off", async () => {
  setTestPublicEnv({ NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "false" });
  const { container } = mount(newConfig(), <ProxyTdhGrantEntry />);
  await waitFor(() => expect(container.textContent).toBe(""));
});
