import Image from 'next/image';

export default function JusticeWatermark() {
  return (
    <div className="justice-watermark" aria-hidden="true">
      <Image
        src="/garwah-law-watermark.svg"
        alt=""
        width={600}
        height={600}
        priority
        className="justice-svg"
      />
    </div>
  );
}
