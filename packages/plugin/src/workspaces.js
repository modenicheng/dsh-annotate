/**
 * Read the main-directory view the annotation picker uses across DSH shapes.
 *
 * DSH 0.4 moved a Workspace's directory into the environment its
 * `defaultEnvironmentId` names; older hosts kept `Workspace.path`. The picker
 * wire keeps its `path` field: always the directory a new Session starts in.
 *
 * @module dsh-marker/workspaces
 */

/**
 * The directory a new Session of this Workspace starts in.
 * @param {any} registry the mounted `workspaceRegistry`
 * @param {any} workspace
 * @returns {string}
 */
export function workspacePath(registry, workspace) {
  const environments = registry?.environments
  if (typeof environments?.mainDirectory === 'function' && typeof workspace?.defaultEnvironmentId === 'string') {
    return environments.mainDirectory(workspace.defaultEnvironmentId)
  }
  return typeof workspace?.path === 'string' ? workspace.path : ''
}

/**
 * One Workspace in the picker's own vocabulary.
 * @param {any} registry
 * @param {any} workspace
 * @returns {{ id: string, title: string, path: string }}
 */
export function describeWorkspace(registry, workspace) {
  return { id: workspace.id, title: workspace.title, path: workspacePath(registry, workspace) }
}

/**
 * The host's first-use Workspace when it has one.
 *
 * DSH 0.4 lets Workspace titles repeat, so prefer the registry's durable
 * default identity. `initializeDefault` calls its directory resolver only
 * when it is about to create a Workspace; the rejecting resolver keeps this
 * lookup read-only. An absent default is valid, and a registry that has not
 * started yet fails the same way, so both answer `undefined`.
 * @param {any} registry
 * @returns {Promise<any | undefined>}
 */
export async function defaultWorkspace(registry) {
  if (typeof registry?.initializeDefault === 'function') {
    try {
      return await registry.initializeDefault(() => {
        throw new Error('dsh-marker: default workspace lookup is read-only')
      })
    } catch {
      return undefined
    }
  }
  try {
    const listed = typeof registry?.list === 'function' ? registry.list() : []
    return listed.find((workspace) => workspace?.title === 'default-workspace')
  } catch {
    return undefined
  }
}
