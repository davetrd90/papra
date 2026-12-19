import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from 'solid-js';
import { Polymorphic } from '@kobalte/core/polymorphic';
import { splitProps } from 'solid-js';
import { cn } from '@/modules/shared/style/cn';

export function AppLogo<T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, { class?: string }>,
) {
  const [local, rest] = splitProps(props, ['class']);

  return (
    <Polymorphic
      as="div"
      class={cn(`text-lg flex items-center gap-2 font-semibold group`, local.class)}
      {...rest}
    >
      <img src="/keepsake-logo.png" alt="" class="size-7 rounded-lg" />
      Keepsake
    </Polymorphic>
  );
}
