import {
  getArtworkCaption,
  getArtworkExportUrl,
  type ArtworkShareDetails,
} from "@/components/artwork-share/artworkShare";
import {
  GRADIENT_CONTRACT,
  MEMES_CONTRACT,
  NEXTGEN_CONTRACT,
} from "@/constants/constants";

const artwork = (
  overrides: Partial<ArtworkShareDetails>
): ArtworkShareDetails => ({
  kind: "memes",
  tokenId: 7,
  title: "Meme #7",
  artist: "Artist",
  collection: "The Memes",
  ...overrides,
});

describe("getArtworkExportUrl", () => {
  it.each([
    ["memes", MEMES_CONTRACT, 7],
    ["gradient", GRADIENT_CONTRACT, 12],
    ["nextgen", NEXTGEN_CONTRACT, 10000000042],
  ] as const)(
    "identifies %s artwork by contract and token ID only",
    (kind, contract, tokenId) => {
      const url = new URL(
        getArtworkExportUrl(
          artwork({
            kind,
            tokenId,
            title: "Injected title",
            artist: "Injected artist",
            collection: "Injected collection",
          }),
          "story"
        )
      );

      expect(url.pathname).toBe(`/api/og-metadata/nfts/${contract}/${tokenId}`);
      expect([...url.searchParams.entries()]).toEqual([["format", "story"]]);
    }
  );
});

describe("getArtworkCaption", () => {
  const url = "https://6529.io/the-memes/7";

  it.each([
    ["ar", "بواسطة"],
    ["fa-IR", "اثر"],
    ["he-IL", "מאת"],
    ["ur-PK", "از"],
  ] as const)(
    "isolates the artist and the collection in %s, and nothing else",
    (locale, by) => {
      expect(getArtworkCaption(artwork({}), locale)).toBe(
        `Meme #7\n${by} \u2068Artist\u2069 · \u2068The Memes\u2069\n${url}`
      );
    }
  );

  it.each(["ar", "fa-IR", "he-IL", "ur-PK"] as const)(
    "adds no direction characters in %s when there is no artist",
    (locale) => {
      expect(getArtworkCaption(artwork({ artist: " " }), locale)).toBe(
        `Meme #7\nThe Memes\n${url}`
      );
    }
  );

  it.each(["en-US", "de-DE", "ja-JP"] as const)(
    "adds no direction characters in %s",
    (locale) => {
      expect(getArtworkCaption(artwork({}), locale)).not.toMatch(
        /[\u2066-\u2069]/u
      );
    }
  );
});
