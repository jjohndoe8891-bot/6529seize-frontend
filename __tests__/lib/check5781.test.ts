import { isHandle, isKnownHandle } from "@/lib/chain/codec/rules";
import { recipientOf } from "@/lib/chain-ptdh/grantRules";
import { handleOf } from "@/lib/chain-transactions/send";
import { readCompletedIdentity } from "@/lib/identity-page/completedIdentity";

// name as typed, the handle it should be read as (null: refused)
const NAMES: [string, string | null][] = [
  ["riverboat", "riverboat"],
  ["@riverboat", "riverboat"],
  ["abc", "abc"],
  ["abcdefghijklmno", "abcdefghijklmno"],
  ["abcdefghijklmnop", null],
  ["ab", null],
  ["T-riverboat", "t-riverboat"],
  ["t-riverboat", "t-riverboat"],
  ["@T-RIVERBOAT", "t-riverboat"],
  ["T-12345678", "t-12345678"],
  ["T-river_boat", "t-river_boat"],
  ["T-________", "t-________"],
  ["T-1234567890123", "t-1234567890123"],
  ["T-1234567", null],
  ["T-12345678901234", null],
  ["T-river-boat", null],
  ["T-", null],
  ["T--riverboat", null],
  ["-riverboat", null],
  ["river-boat", null],
  ["tt-riverboat", null],
  ["T\u2011riverboat", null],
  ["T-riverb\u00f6at", null],
  ["T-riverboat\nx", null],
  ["T-river boat", null],
];

describe.each(NAMES)("%j", (typed, handle) => {
  it("Send", () => expect(handleOf(typed)).toBe(handle));
  it("proxy TDH", () =>
    expect(recipientOf(typed)).toEqual(
      handle === null ? { kind: "invalid" } : { kind: "handle", handle }
    ));
  it("known handle", () =>
    expect(isKnownHandle(typed.replace(/^@/, "").toLowerCase())).toBe(
      handle !== null
    ));
});

it("the codec's own rule still refuses a T- name", () => {
  expect(isHandle("t-riverboat")).toBe(false);
  expect(isHandle("riverboat")).toBe(true);
});

describe("profile fallback", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });
  const asked = async (name: string) => {
    const fetchMock = jest.fn().mockRejectedValue(new Error("offline"));
    globalThis.fetch = fetchMock as never;
    const error = await readCompletedIdentity(name).then(
      () => "",
      (e: Error) => String(e.message)
    );
    return { refused: error === "Invalid identity", error };
  };
  it.each(["riverboat", "T-riverboat", "T-1234567890123"])("asks the API for %s", async (n) => {
    expect((await asked(n)).refused).toBe(false);
  });
  it.each(["T-1234567", "T-12345678901234", "river-boat", "x-riverboat"])("refuses %s", async (n) => {
    expect((await asked(n)).refused).toBe(true);
  });
});

it("general transaction form: a T- name passes its handle field", () => {
  const { textValue } = jest.requireActual("@/lib/chain-transactions/do/leafValues");
  const type = { kind: "string", max: 15 };
  expect(textValue("handle", "riverboat", type)).toEqual({ value: "riverboat" });
  expect(textValue("handle", "T-riverboat", type)).toEqual({ value: "t-riverboat" });
  expect(textValue("handle", "x-riverboat", type)).toHaveProperty("problem");
});
