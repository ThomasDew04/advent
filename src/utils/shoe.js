// Heeft ze haar schoen al gezet (knop op het kaartje van 5 december)? Wordt in de browser onthouden.
// Om opnieuw te testen: ?reset aan de URL toevoegen (wist dit ook).

const KEY = 'advent-shoe'

if (new URLSearchParams(window.location.search).has('reset')) localStorage.removeItem(KEY)

export const isShoeSet = () => localStorage.getItem(KEY) === '1'

export const setShoe = () => localStorage.setItem(KEY, '1')
