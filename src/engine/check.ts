import { BUILTIN_MUSIC, BUILTIN_PALETTES, contrast } from './moods.ts';
import { NOWHERE, PLAYER } from './schema.ts';
import type { Condition, Effect, FactValue, Mood, Problem, Story, Text } from './schema.ts';
import { verbTable } from './vocabulary.ts';
import { keywords, suggest } from './words.ts';

/** Checks everything the schema can't: that names refer to real things, and that the story hangs together. */
export function checkStory(story: Story, assets: ReadonlySet<string>): Problem[] {
  const problems: Problem[] = [];
  const error = (path: string, message: string) => problems.push({ severity: 'error', path, message });
  const warn = (path: string, message: string) => problems.push({ severity: 'warning', path, message });

  const rooms = Object.keys(story.rooms);
  const items = Object.keys(story.items);
  const characters = Object.keys(story.characters);
  const movable = [...items, ...characters];
  const scenery = Object.values(story.rooms).flatMap((room) => Object.keys(room.scenery));
  const things = [...new Set([...movable, ...scenery])];
  const facts = Object.keys(story.facts);
  const verbs = verbTable(story);
  const actions = Object.keys(verbs).filter((id) => !verbs[id]!.free);
  const topics = Object.values(story.characters).flatMap((c) => Object.keys(c.topics));
  const palettes = [...Object.keys(BUILTIN_PALETTES), ...Object.keys(story.palettes)];
  const musics = [...Object.keys(BUILTIN_MUSIC), ...Object.keys(story.music)];
  const endings = Object.keys(story.endings);

  const factsRead = new Set<string>();
  const factsWritten = new Map<string, string>();
  const endingsUsed = new Set<string>();
  const gotos = new Set<string>();

  function reference(path: string, kind: string, name: string, known: readonly string[]): boolean {
    if (known.includes(name)) return true;
    const near = suggest(name, known);
    error(path, `there is no ${kind} called "${name}".${near ? ` Did you mean "${near}"?` : ''}`);
    return false;
  }

  function place(path: string, name: string): void {
    if (name !== PLAYER && name !== NOWHERE) reference(path, 'room', name, rooms);
  }

  function asset(path: string, name: string): void {
    if (assets.has(name)) return;
    const near = suggest(name, assets);
    error(
      path,
      assets.size === 0
        ? `"${name}" is missing. Stories with images or music must be a ZIP with an assets folder.`
        : `there is no file called "${name}" in the ZIP.${near ? ` Did you mean "${near}"?` : ''}`,
    );
  }

  function factValue(path: string, name: string, value: FactValue): void {
    if (!reference(path, 'fact', name, facts)) return;
    const expected = typeof story.facts[name]!.initial;
    if (typeof value !== expected) error(path, `"${name}" holds a ${expected}, not a ${typeof value}.`);
  }

  function checkCondition(path: string, when: Condition | undefined): void {
    if (!when) return;
    if (when.room !== undefined) reference(`${path}.room`, 'room', when.room, rooms);
    if (when.action !== undefined) reference(`${path}.action`, 'action', when.action, actions);
    if (when.target !== undefined) reference(`${path}.target`, 'thing', when.target, things);
    if (when.with !== undefined) reference(`${path}.with`, 'thing', when.with, things);
    if (when.topic !== undefined && when.action === 'ask') {
      reference(`${path}.topic`, 'topic', when.topic, topics);
    }
    if (when.has !== undefined) reference(`${path}.has`, 'item', when.has, items);
    for (const [name, value] of Object.entries(when.facts ?? {})) {
      factValue(`${path}.facts.${name}`, name, value);
      factsRead.add(name);
    }
    for (const name of [when.remembers ?? []].flat()) {
      factsRead.add(name);
      if (reference(`${path}.remembers`, 'fact', name, facts) && story.facts[name]!.scope !== 'remembered') {
        error(`${path}.remembers`, `"${name}" resets with the loop. Use "facts", or change its scope to "remembered".`);
      }
    }
    if (when.loop !== undefined && !story.loop) error(`${path}.loop`, 'this story has no "loop" section.');
    when.any?.forEach((inner, i) => checkCondition(`${path}.any.${i}`, inner));
    checkCondition(`${path}.not`, when.not);
  }

  function checkText(path: string, text: Text | undefined): void {
    if (Array.isArray(text)) text.forEach((variant, i) => checkCondition(`${path}.${i}.when`, variant.when));
  }

  function checkMood(path: string, mood: Mood | undefined): void {
    if (mood?.palette !== undefined) reference(`${path}.palette`, 'palette', mood.palette, palettes);
    if (mood?.music !== undefined) reference(`${path}.music`, 'music', mood.music, musics);
  }

  function checkEffect(path: string, effect: Effect, isAction: boolean): void {
    checkText(`${path}.say`, effect.say);
    checkText(`${path}.reset`, effect.reset);
    for (const [name, value] of Object.entries(effect.set ?? {})) {
      factValue(`${path}.set.${name}`, name, value);
      factsWritten.set(name, `${path}.set.${name}`);
    }
    for (const [name, value] of Object.entries(effect.add ?? {})) {
      factValue(`${path}.add.${name}`, name, value);
      factsWritten.set(name, `${path}.add.${name}`);
    }
    if (effect.give !== undefined) reference(`${path}.give`, 'item', effect.give, items);
    if (effect.move) {
      reference(`${path}.move.thing`, 'item or character', effect.move.thing, movable);
      place(`${path}.move.to`, effect.move.to);
    }
    if (effect.remove !== undefined) reference(`${path}.remove`, 'item or character', effect.remove, movable);
    if (effect.goto !== undefined) {
      reference(`${path}.goto`, 'room', effect.goto, rooms);
      gotos.add(effect.goto);
    }
    if (effect.mood !== undefined && effect.mood !== 'default') checkMood(`${path}.mood`, effect.mood);
    if (effect.end !== undefined) {
      reference(`${path}.end`, 'ending', effect.end, endings);
      endingsUsed.add(effect.end);
    }
    if (effect.default && !isAction) error(`${path}.default`, 'only "action" rules can run the default behaviour.');
  }

  reference('start', 'room', story.start, rooms);
  checkText('intro', story.intro);
  checkMood('mood', story.mood);

  for (const [id, room] of Object.entries(story.rooms)) {
    const at = `rooms.${id}`;
    if (id === PLAYER || id === NOWHERE) error(at, `"${id}" is a reserved name. Choose another.`);
    checkText(`${at}.description`, room.description);
    checkMood(`${at}.mood`, room.mood);
    if (room.image) asset(`${at}.image.src`, room.image.src);
    for (const [direction, exit] of Object.entries(room.exits)) {
      reference(`${at}.exits.${direction}`, 'room', exit.to, rooms);
      checkCondition(`${at}.exits.${direction}.when`, exit.when);
      checkText(`${at}.exits.${direction}.blocked`, exit.blocked);
    }
    for (const [sceneryId, thing] of Object.entries(room.scenery)) {
      const path = `${at}.scenery.${sceneryId}`;
      if (movable.includes(sceneryId)) error(path, `"${sceneryId}" is already the id of an item or character.`);
      checkText(`${path}.description`, thing.description);
      checkText(`${path}.read`, thing.read);
      checkCondition(`${path}.when`, thing.when);
    }
  }

  for (const [id, item] of Object.entries(story.items)) {
    place(`items.${id}.at`, item.at);
    checkText(`items.${id}.description`, item.description);
    checkText(`items.${id}.read`, item.read);
    checkText(`items.${id}.here`, item.here);
  }

  for (const [id, character] of Object.entries(story.characters)) {
    const at = `characters.${id}`;
    if (items.includes(id)) error(at, `"${id}" is already the id of an item.`);
    if (character.at !== NOWHERE) reference(`${at}.at`, 'room', character.at, rooms);
    checkText(`${at}.description`, character.description);
    checkText(`${at}.here`, character.here);
    checkText(`${at}.greeting`, character.greeting);
    checkText(`${at}.unknown`, character.unknown);
    for (const [topic, { reply }] of Object.entries(character.topics)) {
      checkText(`${at}.topics.${topic}.reply`, reply);
    }
  }

  for (const [id, verb] of Object.entries(story.verbs)) {
    checkText(`verbs.${id}.reply`, verb.reply);
    verb.suggest?.on.forEach((thing, i) => reference(`verbs.${id}.suggest.on.${i}`, 'thing', thing, things));
    checkCondition(`verbs.${id}.suggest.when`, verb.suggest?.when);
  }
  for (const [id, music] of Object.entries(story.music)) {
    if ('file' in music) asset(`music.${id}.file`, music.file);
  }

  story.rules.forEach((rule, i) => {
    checkCondition(`rules.${i}.when`, rule.when);
    rule.do.forEach((effect, j) => checkEffect(`rules.${i}.do.${j}`, effect, rule.on === 'action'));
  });
  story.hints.forEach((hint, i) => checkCondition(`hints.${i}.when`, hint.when));

  for (const [id, ending] of Object.entries(story.endings)) {
    checkText(`endings.${id}.text`, ending.text);
    if (!ending.final && !story.loop) {
      error(`endings.${id}.final`, 'only a story with a "loop" section can continue after an ending.');
    }
    if (!endingsUsed.has(id)) warn(`endings.${id}`, 'nothing in the story leads to this ending.');
  }

  checkText('loop.opening', story.loop?.opening);
  checkCondition('loop.restart.when', story.loop?.restart?.when);
  checkText('loop.restart.introduce', story.loop?.restart?.introduce);
  checkText('loop.restart.text', story.loop?.restart?.text);

  for (const [id, fact] of Object.entries(story.facts)) {
    if (fact.scope === 'remembered' && !story.loop) {
      error(`facts.${id}.scope`, 'only a story with a "loop" section can remember facts.');
    }
  }
  for (const [name, path] of factsWritten) {
    if (facts.includes(name) && !factsRead.has(name)) warn(path, `"${name}" is changed here but never used.`);
  }

  checkNames(story, error);
  checkVerbWords(story, error);

  const reached = reachableRooms(story, gotos);
  for (const id of rooms) if (!reached.has(id)) warn(`rooms.${id}`, 'there is no way to reach this room.');

  for (const [id, palette] of Object.entries(story.palettes)) {
    for (const key of ['text', 'dim', 'accent'] as const) {
      const ratio = contrast(palette[key], palette.background);
      if (ratio < 4.5) {
        warn(`palettes.${id}.${key}`, `is hard to read on the background (${ratio.toFixed(1)}:1, aim for 4.5:1).`);
      }
    }
  }
  return problems;
}

/** Things that could share a room must not share a full name, or no answer could tell them apart. */
function checkNames(story: Story, error: (path: string, message: string) => void): void {
  const anywhere = [
    ...Object.entries(story.items).map(([id, item]) => ({ path: `items.${id}`, name: item.names[0]! })),
    ...Object.entries(story.characters).map(([id, c]) => ({ path: `characters.${id}`, name: c.names[0]! })),
  ];
  const report = new Set<string>();
  for (const [roomId, room] of Object.entries(story.rooms)) {
    const here = Object.entries(room.scenery).map(([id, thing]) => ({
      path: `rooms.${roomId}.scenery.${id}`,
      name: thing.names[0]!,
    }));
    const seen = new Map<string, string>();
    for (const { path, name } of [...anywhere, ...here]) {
      const key = keywords(name).join(' ');
      const other = seen.get(key);
      if (other === undefined) seen.set(key, path);
      else if (!report.has(path)) {
        report.add(path);
        error(path, `has the same name as ${other}, "${name}". Players couldn't tell them apart.`);
      }
    }
  }
}

function checkVerbWords(story: Story, error: (path: string, message: string) => void): void {
  const owner = new Map<string, string>();
  for (const [id, verb] of Object.entries(verbTable(story))) {
    for (const words of verb.words) {
      const key = keywords(words).join(' ');
      const other = owner.get(key);
      if (other !== undefined && other !== id) {
        const path = id === 'restart' ? 'loop.restart.words' : `verbs.${id}.words`;
        error(path, `"${words}" already belongs to the action "${other}".`);
      }
      owner.set(key, id);
    }
  }
}

function reachableRooms(story: Story, gotos: ReadonlySet<string>): Set<string> {
  const reached = new Set<string>();
  const queue = [story.start, ...gotos];
  while (queue.length > 0) {
    const id = queue.pop()!;
    if (reached.has(id) || !Object.hasOwn(story.rooms, id)) continue;
    reached.add(id);
    queue.push(...Object.values(story.rooms[id]!.exits).map((exit) => exit.to));
  }
  return reached;
}
