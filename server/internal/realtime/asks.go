package realtime

import (
	"context"
	"log"
	"strconv"
	"time"
)

// A ring waits an hour and an invite ten minutes. After that the friend who
// asked would be forgotten, so who asked whom is kept apart from them: the app
// names that friend and offers to ask them back. It is not a notification and
// nothing is sent for it.

// AskTTL is how long an ask that got no answer is remembered.
const AskTTL = 24 * time.Hour

// keyAsked holds who asked a player to play and has had no answer: one field
// per friend, the time they last asked (unix ms).
func keyAsked(uid int64) string { return "gr:asked:" + strconv.FormatInt(uid, 10) }

// remember notes that from has asked uid to play.
func (h *Hub) remember(uid, from int64) {
	ctx := context.Background()
	pipe := h.rdb.TxPipeline()
	pipe.HSet(ctx, keyAsked(uid), strconv.FormatInt(from, 10), time.Now().UnixMilli())
	pipe.Expire(ctx, keyAsked(uid), AskTTL)
	if _, err := pipe.Exec(ctx); err != nil {
		log.Printf("remember that %d asked %d: %v", from, uid, err)
	}
}

// answered forgets that from asked uid: uid has asked them back, or said no.
func (h *Hub) answered(uid, from int64) {
	h.rdb.HDel(context.Background(), keyAsked(uid), strconv.FormatInt(from, 10))
}

// Parted forgets every ask between two who are friends no longer.
func (h *Hub) Parted(a, b int64) { h.together(a, []int64{b}) }

// together forgets every ask between uid and the others at their table, and any
// ring between them: meeting answers it.
func (h *Hub) together(uid int64, others []int64) {
	if len(others) == 0 {
		return
	}
	ctx := context.Background()
	pipe := h.rdb.Pipeline()
	mine := strconv.FormatInt(uid, 10)
	for _, id := range others {
		pipe.HDel(ctx, keyAsked(uid), strconv.FormatInt(id, 10))
		pipe.HDel(ctx, keyAsked(id), mine)
		pipe.Del(ctx, keyRung(uid, id), keyRung(id, uid))
	}
	if _, err := pipe.Exec(ctx); err != nil {
		log.Printf("clear asks around %d: %v", uid, err)
	}
}

// Asked says which friends have asked uid to play and had no answer, and when
// each last did (unix ms).
func (h *Hub) Asked(uid int64) map[int64]int64 {
	kept, err := h.rdb.HGetAll(context.Background(), keyAsked(uid)).Result()
	if err != nil {
		return nil
	}
	since := time.Now().Add(-AskTTL).UnixMilli()
	out := map[int64]int64{}
	for field, v := range kept {
		from, err1 := strconv.ParseInt(field, 10, 64)
		at, err2 := strconv.ParseInt(v, 10, 64)
		if err1 == nil && err2 == nil && at > since {
			out[from] = at
		}
	}
	return out
}
