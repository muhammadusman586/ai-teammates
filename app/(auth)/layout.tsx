import Image from "next/image"

const LANDING_URL = "https://ai-teammates-landing.vercel.app"

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex w-full max-w-6xl px-4 py-2 sm:px-6">
        <a
          href={LANDING_URL}
          className="flex min-h-11 items-center gap-2 rounded-lg font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Image src="/logo.svg" alt="" width={28} height={28} unoptimized />
          ai-teammates
        </a>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pt-4 pb-12">
        <p className="animate-in text-center text-muted-foreground duration-500 fade-in motion-reduce:animate-none">
          AI teammates with their own computers
        </p>
        {children}
      </main>
    </div>
  )
}
