import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function DiscordIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      width={size}
      height={size}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M18.942 5.556a16.3 16.3 0 0 0-4.126-1.3.06.06 0 0 0-.063.03c-.178.32-.376.738-.515 1.067a15.25 15.25 0 0 0-4.573 0 10.5 10.5 0 0 0-.522-1.067.06.06 0 0 0-.063-.03 16.3 16.3 0 0 0-4.126 1.3.05.05 0 0 0-.024.02C2.34 9.283 1.71 12.91 2.02 16.494a.06.06 0 0 0 .023.043 16.4 16.4 0 0 0 5.06 2.56.06.06 0 0 0 .066-.022c.39-.533.737-1.096 1.035-1.69a.06.06 0 0 0-.032-.084 10.7 10.7 0 0 1-1.57-.75.06.06 0 0 1-.006-.1c.105-.078.21-.16.31-.24a.06.06 0 0 1 .062-.008c3.285 1.5 6.84 1.5 10.087 0a.06.06 0 0 1 .063.007c.1.082.205.164.31.242a.06.06 0 0 1-.005.1c-.5.3-1.03.55-1.57.75a.06.06 0 0 0-.032.084c.305.593.652 1.156 1.035 1.688a.06.06 0 0 0 .066.023 16.3 16.3 0 0 0 5.064-2.56.06.06 0 0 0 .022-.043c.364-4.143-.61-7.74-2.908-10.918a.05.05 0 0 0-.024-.02ZM9.68 14.33c-.99 0-1.8-.91-1.8-2.03 0-1.12.8-2.03 1.8-2.03 1 0 1.81.92 1.8 2.03 0 1.12-.8 2.03-1.8 2.03Zm4.64 0c-.99 0-1.8-.91-1.8-2.03 0-1.12.8-2.03 1.8-2.03 1 0 1.81.92 1.8 2.03 0 1.12-.8 2.03-1.8 2.03Z" />
    </svg>
  );
}

export function InstagramIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      width={size}
      height={size}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}
