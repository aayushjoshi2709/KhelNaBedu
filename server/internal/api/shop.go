package api

import (
	"encoding/json"
	"net/http"
)

// The shop sells looks, paid for with coins. Coins come only from playing
// (one per XP earned); they cannot be bought, and nothing here expires or is
// held back to rush anyone.

type shopItem struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Kind  string `json:"kind"` // "frame": a ring around the avatar
	Price int    `json:"price"`
	Owned bool   `json:"owned"`
}

// The app draws each frame by id (see FRAMES in app/src/theme.ts).
var shopItems = []shopItem{
	{ID: "violet", Name: "Violet ring", Kind: "frame", Price: 50},
	{ID: "sky", Name: "Sky ring", Kind: "frame", Price: 100},
	{ID: "mint", Name: "Mint ring", Kind: "frame", Price: 150},
	{ID: "berry", Name: "Berry ring", Kind: "frame", Price: 250},
	{ID: "gold", Name: "Gold ring", Kind: "frame", Price: 500},
	{ID: "double", Name: "Double gold", Kind: "frame", Price: 1000},
}

func shopItemByID(id string) *shopItem {
	for i := range shopItems {
		if shopItems[i].ID == id {
			return &shopItems[i]
		}
	}
	return nil
}

// authed runs a handler only for a logged-in caller.
func (a *App) authed(h func(http.ResponseWriter, *http.Request, claims)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, ok := a.auth(r)
		if !ok {
			fail(w, 401, "Please log in again")
			return
		}
		h(w, r, c)
	}
}

func (a *App) frameOf(uid int64) string {
	var f string
	a.db.QueryRow(`SELECT frame FROM users WHERE id = $1`, uid).Scan(&f)
	return f
}

type shopView struct {
	Coins int        `json:"coins"`
	Frame string     `json:"frame"`
	Items []shopItem `json:"items"`
}

func (a *App) shopFor(uid int64) (shopView, error) {
	v := shopView{Items: make([]shopItem, len(shopItems))}
	copy(v.Items, shopItems)
	if err := a.db.QueryRow(`SELECT coins, frame FROM users WHERE id = $1`, uid).Scan(&v.Coins, &v.Frame); err != nil {
		return v, err
	}
	rows, err := a.db.Query(`SELECT item FROM owned WHERE uid = $1`, uid)
	if err != nil {
		return v, err
	}
	defer rows.Close()
	own := map[string]bool{}
	for rows.Next() {
		var it string
		rows.Scan(&it)
		own[it] = true
	}
	for i := range v.Items {
		v.Items[i].Owned = own[v.Items[i].ID]
	}
	return v, nil
}

func (a *App) shop(w http.ResponseWriter, r *http.Request, c claims) {
	v, err := a.shopFor(c.UID)
	if err != nil {
		fail(w, 500, "Could not load the shop")
		return
	}
	writeJSON(w, 200, v)
}

// shopBuy takes the coins and hands over the item in one transaction, so a
// double tap cannot pay twice or go below zero.
func (a *App) shopBuy(w http.ResponseWriter, r *http.Request, c claims) {
	var in struct {
		ID string `json:"id"`
	}
	json.NewDecoder(r.Body).Decode(&in)
	it := shopItemByID(in.ID)
	if it == nil {
		fail(w, 400, "No such item")
		return
	}
	tx, err := a.db.Begin()
	if err != nil {
		fail(w, 500, "Could not buy that")
		return
	}
	defer tx.Rollback()
	res, err := tx.Exec(`INSERT INTO owned (uid, item) VALUES ($1, $2) ON CONFLICT DO NOTHING`, c.UID, it.ID)
	if err != nil {
		fail(w, 500, "Could not buy that")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, 409, "You already have that")
		return
	}
	res, err = tx.Exec(`UPDATE users SET coins = coins - $2, frame = $3 WHERE id = $1 AND coins >= $2`, c.UID, it.Price, it.ID)
	if err != nil {
		fail(w, 500, "Could not buy that")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, 402, "Not enough coins yet")
		return
	}
	if err := tx.Commit(); err != nil {
		fail(w, 500, "Could not buy that")
		return
	}
	a.shop(w, r, c)
}

// shopWear puts on an owned frame, or takes it off with an empty id.
func (a *App) shopWear(w http.ResponseWriter, r *http.Request, c claims) {
	var in struct {
		ID string `json:"id"`
	}
	json.NewDecoder(r.Body).Decode(&in)
	if in.ID != "" {
		var has bool
		a.db.QueryRow(`SELECT EXISTS (SELECT 1 FROM owned WHERE uid = $1 AND item = $2)`, c.UID, in.ID).Scan(&has)
		if !has {
			fail(w, 403, "You do not have that yet")
			return
		}
	}
	if _, err := a.db.Exec(`UPDATE users SET frame = $2 WHERE id = $1`, c.UID, in.ID); err != nil {
		fail(w, 500, "Could not change that")
		return
	}
	a.shop(w, r, c)
}
