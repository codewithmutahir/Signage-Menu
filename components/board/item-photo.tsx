import Image from "next/image";

import type { ItemImage } from "@/lib/menu/types";

type ItemPhotoProps = {
  image: ItemImage;
  alt: string;
  variant: "board" | "thumb";
};

export function ItemPhoto({ image, alt, variant }: ItemPhotoProps) {
  const borderWidth = image.borderWidth > 0 ? `${image.borderWidth * 0.045}em` : "0";
  return (
    <span
      className={variant === "board" ? "it-photo" : "item-thumb"}
      style={{
        borderRadius: `${image.radius}%`,
        borderColor: image.borderColor,
        borderStyle: image.borderWidth > 0 ? "solid" : "none",
        borderWidth,
      }}
    >
      <Image
        alt={alt}
        src={image.src}
        fill
        sizes={variant === "board" ? "256px" : "56px"}
        quality={70}
        style={{ objectFit: image.fit }}
      />
    </span>
  );
}
