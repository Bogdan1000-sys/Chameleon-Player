import { generateId } from '../models/track.js';

/** A list of objects with ids in localStorage (albums, authors). */
export class EntityStore {
  #key;

  constructor(key) {
    this.#key = key;
  }

  getAll() {
    try {
      return JSON.parse(localStorage.getItem(this.#key)) ?? [];
    } catch {
      return [];
    }
  }

  find(id) {
    return this.getAll().find((item) => item.id === id) ?? null;
  }

  create(fields) {
    const item = { id: generateId(), ...fields };
    this.replaceAll([...this.getAll(), item]);
    return item;
  }

  update(id, patch) {
    this.replaceAll(this.getAll().map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  remove(id) {
    this.replaceAll(this.getAll().filter((item) => item.id !== id));
  }

  replaceAll(items) {
    localStorage.setItem(this.#key, JSON.stringify(items));
  }
}