import { toast } from 'sonner';
import { text } from './texts';

export const reasonOf = (error) => (typeof error === 'string' ? error : (error?.message ?? ''));

// runs it and says so when it did not work
export const attempt = async (task, label = 'deltaFailed') => {
  try {
    return await task();
  } catch (error) {
    console.error('delta:', error);
    toast.error(text(label), { description: reasonOf(error).slice(0, 300) });

    return undefined;
  }
};
