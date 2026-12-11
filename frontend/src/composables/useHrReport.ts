import { onBeforeUnmount, ref, watch } from 'vue'
import { getAuthErrorMessage } from '../api/auth.api'
import type { HrPageInput, HrReport } from '../types/hr'

export function useHrReport(filters: () => unknown[], enabled: () => boolean, request: (input: HrPageInput) => Promise<HrReport>, detailFilters: () => unknown[] = () => []) {
  const report = ref<HrReport | null>(null), loading = ref(false), error = ref('')
  const page = ref(1), pageSize = ref(20), search = ref('')
  let version = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  async function load() {
    clearTimeout(timer)
    const current = ++version
    error.value = ''
    if (!enabled()) { loading.value = false; return }
    loading.value = true
    try {
      const normalizedSearch = (search.value ?? '').trim()
      const result = await request({ page: page.value, pageSize: pageSize.value, ...(normalizedSearch ? { search: normalizedSearch } : {}) })
      if (current === version) report.value = result
    } catch (cause) { if (current === version) error.value = getAuthErrorMessage(cause) }
    finally { if (current === version) loading.value = false }
  }
  watch(() => [...filters(), ...detailFilters(), search.value, pageSize.value], () => { page.value = 1 })
  watch(() => [...filters(), ...detailFilters(), search.value, page.value, pageSize.value, enabled()], (next, previous) => {
    version++; clearTimeout(timer); error.value = ''
    // Keep the overview in place while searching/paging; clear it when its scope changes.
    const scopeLength = filters().length
    if (!previous || next.slice(0, scopeLength).some((value, index) => value !== previous[index]) || next.at(-1) !== previous.at(-1)) report.value = null
    loading.value = enabled()
    timer = setTimeout(load, 200)
  }, { immediate: true })
  onBeforeUnmount(() => { version++; clearTimeout(timer) })
  return { report, loading, error, page, pageSize, search, load }
}
