import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Mount children when the sentinel nears the viewport.
 * Keeps a lightweight shell (min-height / children placeholder) for layout stability.
 * Reuses the same IntersectionObserver pattern as RecommendedProducts.
 */
export function NearViewport({
  children,
  rootMargin = '320px',
  minHeight,
  className,
  placeholder,
}: {
  children: ReactNode
  rootMargin?: string
  minHeight?: number | string
  className?: string
  placeholder?: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = rootRef.current
    if (!el || visible) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
          obs.disconnect()
        }
      },
      { rootMargin },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [rootMargin, visible])

  return (
    <div
      ref={rootRef}
      className={className}
      style={minHeight != null ? { minHeight } : undefined}
    >
      {visible ? children : placeholder}
    </div>
  )
}
