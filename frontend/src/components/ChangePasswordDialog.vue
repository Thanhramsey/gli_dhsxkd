<script setup lang="ts">
import { ref, watch } from 'vue'
import { authApi, getAuthErrorMessage } from '../api/auth.api'

const open = defineModel<boolean>({ default: false })
const emit = defineEmits<{ changed: [] }>()
const oldPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const saving = ref(false)
const error = ref('')
watch(open, () => {
  oldPassword.value = newPassword.value = confirmPassword.value = error.value = ''
  showPassword.value = false
})
async function submit() {
  if (saving.value) return
  error.value = ''
  if (!oldPassword.value) { error.value = 'Vui lòng nhập mật khẩu cũ'; return }
  if (newPassword.value.length < 9) { error.value = 'Mật khẩu mới cần ít nhất 9 ký tự'; return }
  if (newPassword.value === oldPassword.value) { error.value = 'Mật khẩu mới phải khác mật khẩu cũ'; return }
  if (newPassword.value !== confirmPassword.value) { error.value = 'Mật khẩu nhập lại không khớp'; return }
  saving.value = true
  try {
    await authApi.changePassword(oldPassword.value, newPassword.value, confirmPassword.value)
    open.value = false
    emit('changed')
  } catch (cause) { error.value = getAuthErrorMessage(cause) }
  finally { saving.value = false }
}
</script>

<template>
  <v-dialog v-model="open" max-width="480" :persistent="saving">
    <v-card>
      <v-card-title class="password-heading"><v-icon icon="mdi-lock-reset" color="primary" class="mr-2" />Đổi mật khẩu<v-spacer /><v-btn icon="mdi-close" variant="text" size="small" aria-label="Đóng đổi mật khẩu" :disabled="saving" @click="open = false" /></v-card-title>
      <v-form @submit.prevent="submit">
        <v-card-text>
          <v-alert v-if="error" class="mb-4" type="error" variant="tonal" density="compact">{{ error }}</v-alert>
          <v-text-field v-model="oldPassword" label="Mật khẩu cũ" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" variant="outlined" maxlength="128" :disabled="saving" autofocus />
          <v-text-field v-model="newPassword" label="Mật khẩu mới" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" variant="outlined" hint="Từ 9 đến 128 ký tự" persistent-hint maxlength="128" :disabled="saving" />
          <v-text-field v-model="confirmPassword" class="mt-2" label="Nhập lại mật khẩu mới" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" variant="outlined" maxlength="128" :disabled="saving" />
          <v-checkbox v-model="showPassword" label="Hiện mật khẩu" hide-details density="compact" :disabled="saving" />
        </v-card-text>
        <v-card-actions class="px-6 pb-5"><v-spacer /><v-btn :disabled="saving" @click="open = false">Hủy</v-btn><v-btn type="submit" color="primary" variant="flat" :loading="saving" prepend-icon="mdi-content-save-outline">Đổi mật khẩu</v-btn></v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.password-heading{display:flex;align-items:center;padding:16px 20px;background:rgba(var(--v-theme-primary),.08);font-size:18px}
</style>
