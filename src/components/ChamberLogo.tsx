import Image from 'next/image';

export default function ChamberLogo({ className }: { className: string }) {
  return (
    <Image
      src="/garwah-law-emblem.svg"
      alt=""
      aria-hidden="true"
      width={96}
      height={96}
      className={className}
    />
  );
}
