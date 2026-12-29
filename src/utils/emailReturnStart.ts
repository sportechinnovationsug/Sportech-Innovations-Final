import { addressAfterEmail } from './emailReturn';

// Runs first of all (see main.tsx): the app and the sign-in read the address as soon as they load.
const address = addressAfterEmail(window.location.href);
if (address) window.history.replaceState(window.history.state, '', address);
