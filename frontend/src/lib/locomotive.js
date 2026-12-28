let locomotiveScroll = null

export const setLocomotiveScroll = (instance) => {
  locomotiveScroll = instance
}

export const scrollToTop = () => {
  locomotiveScroll?.scrollTo('top', { immediate: true })
}