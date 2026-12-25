/** the rooms with the cards given to each: what a desk wrote for the room, else one card per assigned bed */
export const givenTo = (rooms: [string, number][], written: (room: string) => number | undefined): [string, number][] => rooms.map(([room, beds]) => [room, written(room) ?? beds]);
