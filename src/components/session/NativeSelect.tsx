import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

// shadcn の Select（base-ui）はポップアップ描画で jsdom テストが難しく、モバイルでは
// OS ネイティブのピッカーの方が操作しやすいため、ここでは native select を Input と同じ見た目で使う
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  )
}
