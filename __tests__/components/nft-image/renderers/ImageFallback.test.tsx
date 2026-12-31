import NFTImageRenderer from "@/components/nft-image/renderers/NFTImageRenderer";
import type { BaseNFT } from "@/entities/INFT";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("@/components/nft-image/NFTImageBalance", () => () => null);

it.each([false, true])(
  "uses the thumbnail after larger images fail (thumbnail supplied: %s)",
  (hasThumbnail) => {
    const nft = {
      id: 1,
      name: "Card",
      scaled: "https://example.org/scaled.png",
      image: "https://example.org/image.png",
      thumbnail: hasThumbnail ? "https://example.org/thumb.png" : "",
      metadata: { image: "https://example.org/meta.png" },
    } as BaseNFT;
    render(
      <NFTImageRenderer
        nft={nft}
        height={650}
        showBalance={false}
        imageStyle=""
        heightStyle=""
        bgStyle=""
      />
    );
    const image = screen.getByRole("img", { name: "Card" });
    expect(image).toHaveAttribute("src", nft.scaled);
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", nft.image);
    fireEvent.error(image);
    expect(image).toHaveAttribute(
      "src",
      nft.thumbnail || "https://example.org/meta.png"
    );
  }
);
