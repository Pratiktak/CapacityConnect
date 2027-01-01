
import { useEffect, useRef } from 'react'
import gsap from 'gsap'

const defaultCountFormatter = (value) => String(value)

const usePageMotion = ({
  rootRef,
  isReady,
  revealSelector = '.cc-page-reveal',
  spotlightSelector = '.cc-course-spotlight',
  countSelector = '[data-motion-count]',
  progressSelector = '[data-motion-progress]',
  progressUpdateKey,
  spotlightKey = '',
  replayOnReady = true,
  countFormatter = defaultCountFormatter,
}) => {
  const hasAnimatedRef = useRef(false)
  const previousProgressKeyRef = useRef(progressUpdateKey)

  // Initial page animations
  useEffect(() => {
    const root = rootRef.current

    if (!isReady || !root || hasAnimatedRef.current) return undefined

    hasAnimatedRef.current = true

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    const context = gsap.context(() => {
      const revealItems = [...root.querySelectorAll(revealSelector)]
      const countItems = [...root.querySelectorAll(countSelector)]
      const progressItems = [...root.querySelectorAll(progressSelector)]

      const animateReveal = (elements) => {
        if (!elements.length) return

        if (reducedMotion) {
          gsap.set(elements, {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
          })
          return
        }

        gsap.fromTo(
          elements,
          {
            opacity: 0,
            y: 16,
            filter: 'blur(8px)',
          },
          {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            duration: 0.7,
            stagger: 0.15,
            ease: 'power3.out',
            overwrite: 'auto',
            clearProps: 'filter,transform',
          },
        )
      }

      const animateCount = (element) => {
        const value = Number(element.dataset.motionCount || 0)
        const suffix = element.dataset.motionSuffix || ''

        if (reducedMotion) {
          element.textContent = `${countFormatter(value)}${suffix}`
          return
        }

        const counter = { value: 0 }

        gsap.to(counter, {
          value,
          duration: 0.8,
          ease: 'power2.out',
          onUpdate: () => {
            element.textContent = `${countFormatter(Math.round(counter.value))}${suffix}`
          },
        })
      }

      const animateProgress = (element) => {
        const value = Math.min(
          100,
          Math.max(0, Number(element.dataset.motionProgress || 0)),
        )

        if (reducedMotion) {
          gsap.set(element, { width: `${value}%` })
          return
        }

        gsap.fromTo(
          element,
          { width: '0%' },
          {
            width: `${value}%`,
            duration: 0.7,
            ease: 'power2.out',
            overwrite: 'auto',
          },
        )
      }

      if (reducedMotion || !('IntersectionObserver' in window)) {
        animateReveal(revealItems)
        countItems.forEach(animateCount)
        progressItems.forEach(animateProgress)
        return
      }

      // Prepare reveal elements before they enter the viewport
      if (revealItems.length) {
        gsap.set(revealItems, {
          opacity: 0,
          y: 16,
          filter: 'blur(8px)',
        })
      }

      const observer = new IntersectionObserver(
        (entries) => {
          const visibleReveals = entries
            .filter((entry) => (
              entry.isIntersecting &&
              entry.target.matches(revealSelector)
            ))
            .map((entry) => entry.target)

          const otherVisible = entries.filter((entry) => (
            entry.isIntersecting &&
            !entry.target.matches(revealSelector)
          ))

          if (visibleReveals.length) {
            // Preserve the original document order
            visibleReveals.sort((a, b) => {
              const position = a.compareDocumentPosition(b)
              return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
            })

            animateReveal(visibleReveals)
            visibleReveals.forEach((element) => observer.unobserve(element))
          }

          otherVisible.forEach(({ target }) => {
            if (target.matches(countSelector)) {
              animateCount(target)
            } else if (target.matches(progressSelector)) {
              animateProgress(target)
            }

            observer.unobserve(target)
          })
        },
        { threshold: 0.12 },
      )

      revealItems.forEach((element) => observer.observe(element))
      countItems.forEach((element) => observer.observe(element))
      progressItems.forEach((element) => observer.observe(element))

      return () => observer.disconnect()
    }, root)

    return () => {
      context.revert()
      if (replayOnReady) hasAnimatedRef.current = false
    }
  }, [
    isReady,
    rootRef,
    revealSelector,
    countSelector,
    progressSelector,
    replayOnReady,
    countFormatter,
  ])

  // Animate progress when its data changes
  useEffect(() => {
    const root = rootRef.current

    if (!root || progressUpdateKey === undefined) return undefined

    if (previousProgressKeyRef.current === undefined) {
      previousProgressKeyRef.current = progressUpdateKey
      return undefined
    }

    if (previousProgressKeyRef.current === progressUpdateKey) {
      return undefined
    }

    previousProgressKeyRef.current = progressUpdateKey

    const elements = [...root.querySelectorAll(progressSelector)]
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    const animations = []

    elements.forEach((element) => {
      const to = Math.min(
        100,
        Math.max(0, Number(element.dataset.motionProgress || 0)),
      )

      if (reducedMotion) {
        element.style.width = `${to}%`
        return
      }

      const parentWidth = element.parentElement?.getBoundingClientRect().width || 0
      const currentWidth = element.getBoundingClientRect().width
      const from = parentWidth > 0
        ? (currentWidth / parentWidth) * 100
        : 0

      animations.push(
        gsap.fromTo(
          element,
          { width: `${from}%` },
          {
            width: `${to}%`,
            duration: 0.55,
            ease: 'power2.out',
            overwrite: 'auto',
          },
        ),
      )
    })

    return () => animations.forEach((animation) => animation.kill())
  }, [progressSelector, progressUpdateKey, rootRef])

  // Pointer spotlight effect
  useEffect(() => {
    const root = rootRef.current

    if (
      !root ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return undefined
    }

    const cleanups = []

    root.querySelectorAll(spotlightSelector).forEach((card) => {
      const handlePointerMove = (event) => {
        const bounds = card.getBoundingClientRect()

        card.style.setProperty(
          '--cc-spotlight-x',
          `${event.clientX - bounds.left}px`,
        )

        card.style.setProperty(
          '--cc-spotlight-y',
          `${event.clientY - bounds.top}px`,
        )

        card.classList.add('is-spotlight-active')
      }

      const handlePointerLeave = () => {
        card.classList.remove('is-spotlight-active')
      }

      card.addEventListener('pointermove', handlePointerMove)
      card.addEventListener('pointerleave', handlePointerLeave)

      cleanups.push(() => {
        card.removeEventListener('pointermove', handlePointerMove)
        card.removeEventListener('pointerleave', handlePointerLeave)
        card.classList.remove('is-spotlight-active')
      })
    })

    return () => cleanups.forEach((cleanup) => cleanup())
  }, [rootRef, spotlightKey, spotlightSelector])
}

export default usePageMotion
