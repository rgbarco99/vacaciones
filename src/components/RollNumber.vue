<script setup lang="ts">
/* A figure that turns like a mechanical odometer: each digit is a wheel with 0 to 9, and
   the wheels on the left start later. Screen readers get the plain text. */
import { computed, onMounted, ref } from 'vue'

const oProps = withDefaults(defineProps<{ value: string; instant?: boolean }>(), { instant: false })
const bReady = ref(oProps.instant)

/* Keyed from the right: when a figure gains a digit the units stay the units */
const aTokens = computed(() => {
  const aChars = [...oProps.value]
  return aChars.map((sChar, iIndex) => ({
    key: aChars.length - iIndex,
    char: sChar,
    digit: /\d/.test(sChar) ? Number(sChar) : null,
    delay: Math.min(aChars.length - iIndex, 8) * 38,
  }))
})
onMounted(() => requestAnimationFrame(() => requestAnimationFrame(() => (bReady.value = true))))
</script>

<template>
  <span class="roll">
    <span class="sr-only">{{ value }}</span>
    <span class="roll-face" aria-hidden="true">
      <template v-for="oToken in aTokens" :key="oToken.key">
        <span v-if="oToken.digit !== null" class="roll-wheel">
          <span class="roll-ghost">{{ bReady ? oToken.digit : 0 }}</span>
          <span class="roll-strip" :style="{ '--digit': bReady ? oToken.digit : 0, transitionDelay: `${oToken.delay}ms` }">
            <span v-for="iDigit in 10" :key="iDigit">{{ iDigit - 1 }}</span>
          </span>
        </span>
        <span v-else class="roll-char">{{ oToken.char }}</span>
      </template>
    </span>
  </span>
</template>

<style scoped>
.roll { white-space: pre; }
.roll-face { display: inline-block; line-height: 1.12; }
.roll-wheel { position: relative; display: inline-block; clip-path: inset(0 -0.1em); }
.roll-ghost { visibility: hidden; }
.roll-strip {
  position: absolute; inset: 0 0 auto;
  transform: translateY(calc(var(--digit) * -1.12em));
  transition: transform var(--time-roll) var(--ease-roll);
}
.roll-strip > span { display: grid; justify-content: center; height: 1.12em; }
</style>
