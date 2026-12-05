import Image from "next/image";

/**
 * The Academy Desk logo: the app icon with its rounded corners cut out (public/logo.png). The icons in public/ are made
 * from the same picture. `size` is both height and width. Decorative: the name next to it carries the meaning.
 */
export function BrandMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <Image src="/logo.png" alt="" width={size} height={size} className={`shrink-0 ${className}`} priority />;
}
