// The six dinosaurs, as data. They run alike; looks, boost move and sound differ.
export const SPECIES = [
  { id: 'pip', name: 'Pip', kind: 'Young raptor', body: '#1fae9f', belly: '#ffe6b0', stripe: '#0d5f6e', move: 'Propeller tail', blurb: 'Backpack, antenna, no signal.' },
  { id: 'raptor', name: 'Dash', kind: 'Velociraptor', body: '#ee6a3a', belly: '#ffdfae', stripe: '#8e2338', move: 'Whip sprint', blurb: 'Late for everything, at speed.' },
  { id: 'trex', name: 'Rexy', kind: 'T-Rex', body: '#c8434a', belly: '#ffe0b8', stripe: '#5e1a35', move: 'Tail slam', blurb: 'Big stomp, tiny high fives.' },
  { id: 'trike', name: 'Tank', kind: 'Triceratops', body: '#5b7be0', belly: '#e6ecff', stripe: '#2b2f7d', move: 'Horn charge', blurb: 'Goes through, not around.' },
  { id: 'stego', name: 'Spike', kind: 'Stegosaurus', body: '#74b04a', belly: '#f7efb5', stripe: '#2f6a3a', move: 'Rocket spikes', blurb: 'Runs on solar plates.' },
  { id: 'para', name: 'Toot', kind: 'Parasaurolophus', body: '#e8a93a', belly: '#fff3cf', stripe: '#a13f6b', move: 'Spring tail', blurb: 'Comes with a built-in horn.' },
];
export const speciesId = id => (SPECIES.some(s => s.id === id) ? id : 'pip');
export const SEAT_COLOURS = ['#ffd34a', '#5fd8ff', '#ff7ab8', '#8df07a', '#ff9a4a', '#c79bff'];
