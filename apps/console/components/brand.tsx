import Image from 'next/image';

export function BrandMark({ size = 32 }: { size?: number }) {
  return <Image src="/logo.png" alt="" width={size} height={size} className="rounded-[8px]" priority />;
}
