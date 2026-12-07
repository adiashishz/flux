import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full bg-border-strong outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/40 data-[checked]:bg-ink data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="block size-4 translate-x-[3px] rounded-full bg-surface shadow-sm dark:bg-text-3 transition-transform data-[checked]:translate-x-[19px] data-[checked]:bg-on-ink dark:data-[checked]:bg-on-ink"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
