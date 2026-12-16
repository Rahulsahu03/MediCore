import { useCallback } from 'react'

export function useToast() {
  const toast = useCallback(
    ({ title, description }: { title?: string; description?: string }) => {
      // Simple toast implementation - can be enhanced with a toast provider
      if (title) console.log('Toast:', title, description || '')
    },
    []
  )
  return { toast }
}
