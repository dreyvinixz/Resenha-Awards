import { finalCategories } from './finalBallot.js';

export function tallyFinalBallots(ballots) {
  return finalCategories.map(({name, options}) => {
    const counts = new Map(options.map(option => [option, 0]));
    for (const ballot of ballots) {
      const choice = ballot?.choices?.[name];
      if (counts.has(choice)) counts.set(choice, counts.get(choice) + 1);
    }
    return {
      name,
      counts: [...counts.values()],
      ranking: [...counts].sort((a, b) => b[1] - a[1]),
    };
  });
}
