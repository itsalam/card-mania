import { assertEquals } from 'jsr:@std/assert'
import { purgeQueued } from './purge.ts'

Deno.test('removes each queued user’s files and reports them done', async () => {
  const removed: string[][] = []
  const finished: [string, number, string | null][] = []
  const result = await purgeQueued({
    pending: () =>
      Promise.resolve([
        {
          user_id: 'u1',
          paths: ['user-uploads/u1/a.jpg', 'user-uploads/u1/posts/p/0.jpg'],
        },
        { user_id: 'u2', paths: [] },
      ]),
    remove: (paths) => {
      removed.push(paths)
      return Promise.resolve(paths.length)
    },
    finish: (u, n, e) => {
      finished.push([u, n, e])
      return Promise.resolve()
    },
  })
  assertEquals(result, { users: 2, filesRemoved: 2, failed: 0 })
  assertEquals(removed, [['user-uploads/u1/a.jpg', 'user-uploads/u1/posts/p/0.jpg']]) // nothing to remove for u2
  assertEquals(finished, [
    ['u1', 2, null],
    ['u2', 0, null],
  ])
})

Deno.test('a failed removal is recorded and doesn’t stop the others', async () => {
  const finished: [string, number, string | null][] = []
  const result = await purgeQueued({
    pending: () =>
      Promise.resolve([
        { user_id: 'u1', paths: ['user-uploads/u1/a.jpg'] },
        { user_id: 'u2', paths: ['user-uploads/u2/b.jpg'] },
      ]),
    remove: (paths) =>
      paths[0].includes('u1') ? Promise.reject({ message: 'storage down' }) : Promise.resolve(1),
    finish: (u, n, e) => {
      finished.push([u, n, e])
      return Promise.resolve()
    },
  })
  assertEquals(result, { users: 2, filesRemoved: 1, failed: 1 })
  assertEquals(finished, [
    ['u1', 0, 'storage down'],
    ['u2', 1, null],
  ])
})
