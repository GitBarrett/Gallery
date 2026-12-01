/** Global state of the "Report a bug" dialog (US-60, BugReport mockup). */
export function useBugReportModal() {
  const open = useState('bug-report-modal', () => false)
  return {
    open,
    openModal: () => {
      open.value = true
    },
    closeModal: () => {
      open.value = false
    },
  }
}
