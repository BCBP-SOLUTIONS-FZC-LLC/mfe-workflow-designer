/** `/t/<slug>/workflows`: where the workflow routes start in the current URL (the shell's basename plus `/workflows`). */
export function workflowBase(pathname: string): string {
  const marker = '/workflows'
  const index = pathname.indexOf(marker)
  if (index >= 0) return pathname.slice(0, index + marker.length)
  return '/workflows'
}
