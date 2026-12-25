import { benchProject } from './biurko';
import { mixedProject, tiedProject } from './random';
import { plugTests } from './wtyczki-wspolne';

plugTests('biurko testowe', benchProject()); plugTests('mieszane 1', mixedProject(1)); plugTests('spięte 2', tiedProject(2));
