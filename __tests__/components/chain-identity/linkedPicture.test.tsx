import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Config } from "wagmi";
import ChainIdentityProfile from "@/components/chain-identity/ChainIdentityProfile";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import {
  prepareProfileReplace,
  readCurrentProfile,
} from "@/lib/chain-identity/profileSave";
import { contentCidOf } from "@/lib/identity-content/contentCid";
import { contentOfDoc } from "@/lib/identity-content/profileContent";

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
// The one image read: an uploaded picture loads.
jest.mock("@/hooks/useIdentityImages", () => ({
  useIdentityImages: (picture: unknown) => ({
    picture: picture ? { kind: "shown", src: "blob:uploaded" } : null,
    bannerImage: null,
  }),
}));

const LINK = "https://d3lqz0a4bldqgf.cloudfront.net/pfp/example.webp";
const UPLOADED = contentCidOf(new Uint8Array([42])).text;
const identity = {
  principalId: `0x${"0a".repeat(32)}`,
  profile: {
    docCid: `0x01551220${"11".repeat(32)}`,
    version: 3,
    updatedHeight: 70,
  },
} as unknown as ChainIdentity;

async function openEditor(avatar: string) {
  const doc = {
    principal: identity.principalId,
    version: 3,
    prev: "0x",
    fields: new Map([["avatar", avatar]]),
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
  const remove = await screen.findByRole("button", {
    name: "Remove network picture",
  });
  const box = container.querySelector<HTMLElement>("span.tw-size-16")!;
  return { doc, remove, box };
}

it("control: shows an uploaded picture", async () => {
  const { box } = await openEditor(UPLOADED);
  expect(box.style.backgroundImage).toContain("blob:uploaded");
});

it("the profile page keeps a picture saved as a link", async () => {
  const { doc } = await openEditor(LINK);
  expect(contentOfDoc(doc as never).sitePicture).toBe(true);
});

it("shows a picture saved as a link", async () => {
  const { box } = await openEditor(LINK);
  expect(box.style.backgroundImage).toContain(LINK);
});

it("one click on Remove, then Save, drops the link", async () => {
  const { remove } = await openEditor(LINK);
  await waitFor(() => expect(remove).toBeEnabled());
  fireEvent.click(remove);
  fireEvent.click(screen.getByRole("button", { name: "Save details" }));
  await waitFor(() => expect(prepareProfileReplace).toHaveBeenCalled());
  const fields = jest.mocked(prepareProfileReplace).mock.calls[0]![1];
  expect(fields.get("avatar") ?? "").toBe("");
});
