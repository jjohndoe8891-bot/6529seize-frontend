import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Config } from "wagmi";
import ChainIdentityProfile from "@/components/chain-identity/ChainIdentityProfile";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import {
  prepareProfileReplace,
  readCurrentProfile,
} from "@/lib/chain-identity/profileSave";
import { contentCidOf } from "@/lib/identity-content/contentCid";

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => 6,
}));
jest.mock("@/lib/chain-identity/profileSave", () => ({
  ...jest.requireActual("@/lib/chain-identity/profileSave"),
  readCurrentProfile: jest.fn(),
  prepareProfileReplace: jest.fn(() => new Promise(() => undefined)),
}));
jest.mock("@/lib/identity-content/publication", () => ({
  profileCapabilities: jest.fn(async () => ({ images: true, documents: true })),
  checkCurrentProfile: jest.fn(),
  pinProfile: jest.fn(),
  pinImage: jest.fn(),
}));
// The one image read: an uploaded banner loads.
jest.mock("@/hooks/useIdentityImages", () => ({
  useIdentityImages: (_picture: unknown, banner: unknown) => ({
    picture: null,
    bannerImage: banner ? { kind: "shown", src: "blob:banner" } : null,
  }),
}));

const LINK = "https://d3lqz0a4bldqgf.cloudfront.net/banner/example.webp";
const UPLOADED = contentCidOf(new Uint8Array([42])).text;
const FORMATS = [
  ["uploaded", UPLOADED],
  ["linked", LINK],
] as const;
const identity = {
  principalId: `0x${"0a".repeat(32)}`,
  profile: {
    docCid: `0x01551220${"11".repeat(32)}`,
    version: 3,
    updatedHeight: 70,
  },
} as unknown as ChainIdentity;

beforeEach(() => jest.clearAllMocks());

async function openEditor(banner1: string) {
  const doc = {
    principal: identity.principalId,
    version: 3,
    prev: "0x",
    fields: new Map([["banner1", banner1]]),
  };
  jest.mocked(readCurrentProfile).mockResolvedValue({
    doc,
    unreadable: false,
  } as never);
  const { container } = render(
    <ChainIdentityProfile
      wallet="0x00000000000000000000000000000000000000aa"
      config={{} as Config}
      identity={identity}
      sessionKey={null}
      onChanged={jest.fn()}
    />
  );
  // The saved document has arrived once the form unlocks.
  const bio = container.querySelector<HTMLTextAreaElement>("#chain-profile-bio")!;
  await waitFor(() => expect(bio).toBeEnabled());
  return { bio };
}

async function savedFields() {
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  return jest.mocked(prepareProfileReplace).mock.calls.at(-1)![1];
}

describe.each(FORMATS)("a saved %s banner", (_name, value) => {
  it("starts on the Image tab", async () => {
    await openEditor(value);
    expect(screen.getByRole("tab", { name: "Image" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("offers Remove network banner on the Image tab", async () => {
    await openEditor(value);
    fireEvent.click(screen.getByRole("tab", { name: "Image" }));
    expect(
      screen.getByRole("button", { name: "Remove network banner" })
    ).toBeInTheDocument();
  });

  it("is replaced, not joined, by a second gradient colour", async () => {
    await openEditor(value);
    fireEvent.click(screen.getByRole("tab", { name: "Gradient" }));
    fireEvent.change(document.querySelector("#chain-profile-banner2")!, {
      target: { value: "#123456" },
    });
    const fields = await savedFields();
    expect(fields.get("banner2")).toBe("#123456");
    expect(fields.get("banner1") ?? "").toBe("");
  });

  it("control: a bio-only edit keeps the banner", async () => {
    const { bio } = await openEditor(value);
    fireEvent.change(bio, { target: { value: "hello" } });
    const fields = await savedFields();
    expect(fields.get("banner1")).toBe(value);
  });
});
