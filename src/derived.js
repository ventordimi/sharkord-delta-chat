// A value made of another one. It stays the same while that does.

export const createDerived = (value, derive) => {
  let from;
  let made;

  return {
    get: () => {
      if (value.get() !== from) {
        from = value.get();
        made = derive(from);
      }

      return made;
    },
    subscribe: value.subscribe
  };
};
