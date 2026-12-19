import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { PaperStock } from '../physics/aero'
import { Icon } from './Icon'

const weights: PaperStock[] = [80, 120, 160]
const papers: Record<PaperStock, string> = { 80: 'Copy paper', 120: 'Heavyweight', 160: 'Cardstock' }

function Sheet({ weight }: { weight: PaperStock }) {
  return (
    <svg
      className="sheet"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      fill="none"
    >
      <path d="M3 8 11 3 21 8 13 13Z" />
      {weight >= 120 && <path d="m3 12 10 5 8-5" />}
      {weight === 160 && <path d="m3 16 10 5 8-5" />}
    </svg>
  )
}

function StockName({ weight }: { weight: PaperStock }) {
  return (
    <>
      <Sheet weight={weight} />
      <span className="weight">{weight} gsm</span>
      <span>{papers[weight]}</span>
    </>
  )
}

export function PaperStockPicker({ value, change }: { value: PaperStock; change: (value: PaperStock) => void }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<PaperStock | null>(null)
  const open = cursor !== null

  // A top-layer popover stays clear of the scrolling rail. Keep an exact gap on either side.
  useLayoutEffect(() => {
    if (!open) return
    const list = menu.current!
    const field = trigger.current!.getBoundingClientRect()
    list.style.width = field.width + 'px'
    list.style.left = field.left + 'px'
    // beforetoggle fires before the menu has a box. Measure when it enters the top layer.
    const observer = new ResizeObserver(() => {
      const bottom = trigger.current!.closest('.viewport')!.getBoundingClientRect().bottom
      const above = field.bottom + 8 + list.offsetHeight > bottom && field.top >= list.offsetHeight + 8
      list.style.top = (above ? field.top - list.offsetHeight - 8 : field.bottom + 8) + 'px'
      list.dataset.side = above ? 'top' : 'bottom'
    })
    observer.observe(list)
    const close = () => list.hidePopover()
    window.addEventListener('resize', close)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', close)
    }
  }, [open])

  function choose(weight: PaperStock) {
    menu.current!.hidePopover()
    if (value !== weight) change(weight)
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const key = event.key
    if (open && (key === 'Enter' || key === ' ' || key === 'Tab')) {
      if (key !== 'Tab') event.preventDefault()
      event.stopPropagation()
      choose(cursor)
      return
    }
    const index = weights.indexOf(cursor ?? value)
    let next: PaperStock | undefined
    if (key === 'ArrowDown') next = weights[Math.min(index + 1, weights.length - 1)]
    else if (key === 'ArrowUp') next = weights[Math.max(index - 1, 0)]
    else if (key === 'Home') next = weights[0]
    else if (key === 'End') next = weights[weights.length - 1]
    else if (key.length === 1 && key !== ' ') {
      const matches = weights.filter(
        weight => String(weight).startsWith(key) || papers[weight][0].toLowerCase() === key.toLowerCase()
      )
      next = matches.find(weight => weight > (cursor ?? value)) ?? matches[0]
    }
    if (!next) return
    event.preventDefault()
    if (!open) menu.current!.showPopover()
    setCursor(next)
  }

  return (
    <div className="stock-picker">
      <button
        type="button"
        id="stock"
        role="combobox"
        ref={trigger}
        value={value}
        popoverTarget="stock-options"
        aria-controls="stock-options"
        aria-expanded={open}
        aria-activedescendant={open ? 'paper-' + cursor : undefined}
        onKeyDown={navigate}
      >
        <StockName weight={value} />
        <Icon name="down" size={16} />
      </button>
      <div
        className="stock-options"
        id="stock-options"
        role="listbox"
        aria-label="Paper stock"
        popover="auto"
        ref={menu}
        onBeforeToggle={event => setCursor(event.newState === 'open' ? value : null)}
      >
        {weights.map(weight => (
          <div
            key={weight}
            id={'paper-' + weight}
            role="option"
            aria-selected={value === weight}
            data-current={weight === cursor}
            onPointerDown={event => event.preventDefault()}
            onClick={() => choose(weight)}
          >
            <StockName weight={weight} />
            {weight === value && <Icon name="check" size={16} />}
          </div>
        ))}
      </div>
    </div>
  )
}
