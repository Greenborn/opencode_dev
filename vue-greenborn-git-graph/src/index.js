import GitGraph from './components/GitGraph.vue'
import GitRepoView from './components/GitRepoView.vue'

export { GitGraph, GitRepoView }
export { useGitHistorial } from './composables/useGitHistorial.js'
export { computeLayout } from './layout.js'
export default GitRepoView
