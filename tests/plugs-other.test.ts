import { benchProject } from './helpers/bench-desk';
import { mixedProject, tiedProject } from './helpers/random-desks';
import { plugTests } from './helpers/plug-suites';

plugTests('test desk', benchProject()); plugTests('mixed 1', mixedProject(1)); plugTests('tied 2', tiedProject(2));
