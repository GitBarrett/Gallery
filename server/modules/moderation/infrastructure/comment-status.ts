import { sql } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { comments, photos } from '../../../db/schema'

/** A comment shown or hidden; the capture's counter follows, since it counts the visible comments only (US-70.6). */
export async function setCommentStatus(db: Db | Transaction, commentId: string, status: 'visible' | 'hidden') {
  await db.execute(sql`
    with changed as (
      update ${comments} set status = ${status} where id = ${commentId}::uuid and status <> ${status}
      returning photo_id
    )
    update ${photos} set comments_count = comments_count + ${status === 'visible' ? 1 : -1}
    where ${photos.id} in (select photo_id from changed)`)
}
