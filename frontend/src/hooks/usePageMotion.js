import { useEffect, useRef } from 'react'
import gsap from 'gsap'

const usePageMotion = ({
  rootRef,
  isReady,
  revealSelector = '.cc-page-reveal',
  spotlightSelector = '.cc-course-spotlight',
  countSelector = '[data-motion-count]',
  progressSelector = '[data-motion-progress]',
  spotlightKey = '',
}) => {
  const hasAnimatedRef = useRef(false)

  useEffect(() => {
    if (!isReady || hasAnimatedRef.current || !rootRef.current) return undefined

    hasAnimatedRef.current = true
    const root = rootRef.current
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const animations = []
    const observers = []
    const revealItems = [...root.querySelectorAll(revealSelector)]

    const revealAll = () => {
      revealItems.forEach((item) => {
        item.style.opacity = '1'
        item.style.transform = 'none'
      })
    }

    const animateCount = (element) => {
      const value = Number(element.dataset.motionCount || 0)
      const suffix = element.dataset.motionSuffix || ''

      if (reducedMotion) {
        element.textContent = `${value}${suffix}`
        return
      }

      const counter = { value: 0 }
      animations.push(gsap.to(counter, {
        value,
        duration: 0.45,
        ease: 'power2.out',
        onUpdate: () => {
          element.textContent = `${Math.round(counter.value)}${suffix}`
        },
      }))
    }

    const animateProgress = (element) => {
      const value = Number(element.dataset.motionProgress || 0)

      if (reducedMotion) {
        element.style.width = `${value}%`
        return
      }

      gsap.set(element, { width: '0%' })
      animations.push(gsap.to(element, {
        width: `${value}%`,
        duration: 0.45,
        ease: 'power2.out',
      }))
    }

    const animateReveal = (element) => {
      if (reducedMotion) {
        element.style.opacity = '1'
        element.style.transform = 'none'
        return
      }

      animations.push(gsap.fromTo(element,
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' },
      ))
    }

    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealAll()
      root.querySelectorAll(countSelector).forEach(animateCount)
      root.querySelectorAll(progressSelector).forEach(animateProgress)
    } else {
      const observer = new IntersectionObserver((entries, currentObserver) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return

          const target = entry.target
          if (target.matches(countSelector)) animateCount(target)
          else if (target.matches(progressSelector)) animateProgress(target)
          else animateReveal(target)
          currentObserver.unobserve(target)
        })
      }, { threshold: 0.12 })

      revealItems.forEach((item) => observer.observe(item))
      root.querySelectorAll(countSelector).forEach((element) => observer.observe(element))
      root.querySelectorAll(progressSelector).forEach((element) => observer.observe(element))
      observers.push(observer)
    }

    return () => {
      observers.forEach((observer) => observer.disconnect())
      animations.forEach((animation) => animation.kill())
    }
  }, [countSelector, isReady, progressSelector, revealSelector, rootRef])

  useEffect(() => {
    if (!rootRef.current || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined

    const cleanups = []
    rootRef.current.querySelectorAll(spotlightSelector).forEach((card) => {
      const handlePointerMove = (event) => {
        const bounds = card.getBoundingClientRect()
        card.style.setProperty('--cc-spotlight-x', `${event.clientX - bounds.left}px`)
        card.style.setProperty('--cc-spotlight-y', `${event.clientY - bounds.top}px`)
        card.classList.add('is-spotlight-active')
      }
      const handlePointerLeave = () => card.classList.remove('is-spotlight-active')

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
