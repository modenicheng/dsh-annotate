import assert from 'node:assert/strict'
import test from 'node:test'

import { defaultWorkspace, describeWorkspace, workspacePath } from '../src/workspaces.js'

const ENVIRONMENTS = {
  mainDirectory(id) {
    if (id !== 'env-alpha') throw new Error(`unexpected environment ${id}`)
    return 'D:/coding/alpha'
  },
}

test('DSH 0.4 reads the workspace directory from its default environment', () => {
  const registry = { environments: ENVIRONMENTS }
  const workspace = { id: 'w-alpha', title: 'alpha', defaultEnvironmentId: 'env-alpha', sessionIds: [] }

  assert.equal(workspacePath(registry, workspace), 'D:/coding/alpha')
  assert.deepEqual(describeWorkspace(registry, workspace), {
    id: 'w-alpha',
    title: 'alpha',
    path: 'D:/coding/alpha',
  })
})

test('older hosts keep reading the workspace path', () => {
  assert.equal(workspacePath({}, { id: 'w-alpha', title: 'alpha', path: 'D:/legacy' }), 'D:/legacy')
})

test('a workspace without either path shape reports an empty directory', () => {
  assert.equal(workspacePath({}, { id: 'w-alpha', title: 'alpha' }), '')
})

test('defaultWorkspace uses the durable default identity, not a duplicate title', async () => {
  const durable = { id: 'w-default', title: 'Renamed default', defaultEnvironmentId: 'env-alpha' }
  const registry = {
    environments: ENVIRONMENTS,
    list: () => [{ id: 'w-other', title: 'default-workspace', path: 'D:/other' }],
    initializeDefault: async () => durable,
  }

  assert.equal(await defaultWorkspace(registry), durable)
  assert.deepEqual(describeWorkspace(registry, await defaultWorkspace(registry)), {
    id: 'w-default',
    title: 'Renamed default',
    path: 'D:/coding/alpha',
  })
})

test('defaultWorkspace never creates a missing default through initializeDefault', async () => {
  let resolved = false
  let rejected = false
  const registry = {
    initializeDefault: async (resolve) => {
      resolved = true
      try {
        await resolve()
      } catch {
        rejected = true
      }
      return undefined
    },
  }

  assert.equal(await defaultWorkspace(registry), undefined)
  assert.equal(resolved, true)
  assert.equal(rejected, true, 'the rejecting resolver keeps initializeDefault from creating a workspace')
})

test('a host without initializeDefault still finds the fixed-title default workspace', async () => {
  const legacy = { id: 'w-default', title: 'default-workspace', path: 'D:/documents/default-workspace' }
  const registry = {
    list: () => [{ id: 'w-alpha', title: 'alpha', path: 'D:/alpha' }, legacy],
  }

  assert.equal(await defaultWorkspace(registry), legacy)
})
