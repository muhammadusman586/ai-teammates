import { SidebarTrigger } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

export function PageHeader({
  className,
  children,
}: {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <header
      className={cn(
        "flex h-12 shrink-0 items-center gap-2 border-b px-4",
        className
      )}
    >
      <SidebarTrigger
        aria-label="Open menu"
        className="-ms-2 size-11 md:hidden"
      />
      {children}
    </header>
  )
}
