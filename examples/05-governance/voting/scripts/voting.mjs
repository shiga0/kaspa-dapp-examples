import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('silverscript.py', import.meta.url));
const source = readFileSync(new URL('../contracts/simple-voting.sil', import.meta.url), 'utf8');
const MAX_VOTES = 2 ** 31 - 1;
const tally = ({ yes, no }) => ({ yes, no });
const choiceNumber = choice => choice === 'no' ? 0 : 1;

export const voting = {
  name: 'Voting', historyKey: 'voting', compiler, source, initial: { yes: 0, no: 0 },
  compileArgs: (before, choice) => ({ before: tally(before), choice: choiceNumber(choice) }),
  checkArgs: (before, after, choice) => ({ before: tally(before), after, choice: choiceNumber(choice) }),
  next(before, choice) {
    if (choice !== 'yes' && choice !== 'no') return null;
    if (before[choice] >= MAX_VOTES) return null;
    return { ...tally(before), [choice]: before[choice] + 1 };
  },
  invalid: ({ yes, no }) => ({ yes: yes + 1, no: no + 1 }),
  checkResult: (valid, before, proposed) => ({ valid, before: tally(before), proposed }),
};
