import { cleanUpFixtures } from './fixture';

export default function globalTeardown() {
  cleanUpFixtures();
}
