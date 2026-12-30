package games

// The rules of every game are the app's (app/src/rules), run here by a
// JavaScript interpreter: a game is written once, played offline on the phone
// and checked here at an online table. rules.gen.js is that code packaged for
// the server; after changing the rules run `npm run rules` in app/.

import (
	_ "embed"
	"sync"

	"github.com/dop251/goja"
)

//go:embed rules.gen.js
var rulesJS string

var program = goja.MustCompile("rules.gen.js", rulesJS+"\nrules.server;\n", false)

// engine is one interpreter with the rules loaded. Each is used by one
// goroutine at a time.
type engine struct {
	catalog func() (string, error)
	start   func(id string, n int, now int64) (string, error)
	act     func(id, state string, player int, data string, now int64) (string, error)
	tick    func(id, state string, now int64) (string, error)
	wake    func(id, state string) (int64, error)
	bot     func(id, state string, player int, level string) (string, error)
}

func newEngine() *engine {
	vm := goja.New()
	v, err := vm.RunProgram(program)
	if err != nil {
		panic("game rules: " + err.Error())
	}
	api := v.ToObject(vm)
	e := &engine{}
	for name, fn := range map[string]any{
		"catalog": &e.catalog, "start": &e.start, "act": &e.act,
		"tick": &e.tick, "wake": &e.wake, "bot": &e.bot,
	} {
		if err := vm.ExportTo(api.Get(name), fn); err != nil {
			panic("game rules: " + name + ": " + err.Error())
		}
	}
	return e
}

var engines = sync.Pool{New: func() any { return newEngine() }}

// with runs fn on an interpreter of its own.
func with(fn func(e *engine)) {
	e := engines.Get().(*engine)
	defer engines.Put(e)
	fn(e)
}
