<script setup lang="ts">
const mPaths = {
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  settings: 'M5 7.5h8M17.5 7.5H19M5 16.5h1.5M11 16.5h8M15.2 9.7a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4zM8.8 18.7a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4z',
  trash: 'M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5',
  chevron: 'M7 10l5 5 5-5',
  globe: 'M12 20a8 8 0 100-16 8 8 0 000 16zM4.3 12h15.4M12 4c2.4 2.2 3.5 4.9 3.5 8s-1.1 5.8-3.5 8c-2.4-2.2-3.5-4.9-3.5-8s1.1-5.8 3.5-8z',
  back: 'M14.5 6l-6 6 6 6',
  next: 'M9.5 6l6 6-6 6',
  link: 'M10 6H5.5v12.5H18V14M13.5 5H19v5.5M19 5l-8 8',
  cloud: 'M7.5 18a4 4 0 01-.4-8 5.2 5.2 0 0110-.6A4.3 4.3 0 0117 18z',
  offline: 'M7.5 18a4 4 0 01-.4-8 5.2 5.2 0 0110-.6A4.3 4.3 0 0117 18zM4 4l16 16',
  alert: 'M12 4.5l8.5 15h-17zM12 10v4.2M12 16.8v.2',
  copy: 'M9 9h10v10.5H9zM15 9V4.5H5V15h4',
  download: 'M12 4.5v10M7.8 10.6L12 14.8l4.2-4.2M5 19.5h14',
  pin: 'M12 20.5s6.5-5.6 6.5-10.6a6.5 6.5 0 10-13 0c0 5 6.5 10.6 6.5 10.6zM12 12.2a2.3 2.3 0 100-4.6 2.3 2.3 0 000 4.6z',
  search: 'M10.8 17.1a6.3 6.3 0 100-12.6 6.3 6.3 0 000 12.6zM15.4 15.4l4.6 4.6',
  upload: 'M12 15V5M7.8 9.2L12 5l4.2 4.2M5 19.5h14',
} as const
defineProps<{ name: keyof typeof mPaths; size?: number }>()
</script>

<template>
  <svg :width="size ?? 24" :height="size ?? 24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="mPaths[name]" />
  </svg>
</template>
