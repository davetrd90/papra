import type { Component, ParentComponent } from 'solid-js';
import { createEffect, createSignal, For, on, Show } from 'solid-js';
import { useI18n } from '@/modules/i18n/i18n.provider';
import { Button } from '@/modules/ui/components/button';
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from '../components/dropdown-menu';
import { Sheet, SheetContent, SheetTrigger } from '../components/sheet';
import { useLocation } from '@solidjs/router';

export const LanguageSwitcher: Component = () => {
  const { getLocale, setLocale, locales } = useI18n();
  const languageName = new Intl.DisplayNames(getLocale(), {
    type: 'language',
    languageDisplay: 'standard',
  });

  return (
    <DropdownMenuRadioGroup value={getLocale()} onChange={setLocale}>
      <For each={locales}>
        {(locale) => (
          <DropdownMenuRadioItem value={locale.key} disabled={getLocale() === locale.key}>
            <span translate="no" lang={getLocale() === locale.key ? undefined : locale.key}>
              {locale.name}
            </span>
            <Show when={getLocale() !== locale.key}>
              <span class="text-muted-foreground pl-1">({languageName.of(locale.key)})</span>
            </Show>
          </DropdownMenuRadioItem>
        )}
      </For>
    </DropdownMenuRadioGroup>
  );
};

export const SidenavLayout: ParentComponent<{
  sideNav: Component;
  header?: Component;
  topSection?: Component;
}> = (props) => {
  const [getIsSheetOpen, setIsSheetOpen] = createSignal(false);
  const location = useLocation();

  createEffect(
    on(
      () => location.pathname,
      () => setIsSheetOpen(false),
      { defer: true },
    ),
  );

  return (
    <div class="flex flex-row h-screen min-h-0 bg-background dark:bg-[radial-gradient(900px_circle_at_0%_0%,rgba(217,255,122,0.09),transparent_42%),linear-gradient(180deg,#161513,#0d0c0b)]">
      <div class="w-304px flex-shrink-0 hidden lg:block p-3">
        <div class="h-full overflow-hidden rounded-[28px] border border-black/10 bg-white/72 shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_12px_40px_rgba(0,0,0,0.08)] backdrop-blur-2xl dark:border-white/18 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_18px_50px_rgba(0,0,0,0.45)]">
          <props.sideNav />
        </div>
      </div>

      <div class="flex-1 min-h-0 flex flex-col">
        {props.topSection && <props.topSection />}

        <div class="flex items-center px-6 pt-4">
          <Sheet open={getIsSheetOpen()} onOpenChange={setIsSheetOpen}>
            <SheetTrigger>
              <Button variant="ghost" size="icon" class="lg:hidden mr-2">
                <div class="i-tabler-menu-2 size-6" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              class="border-white/15 bg-background/80 p-0! shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-2xl dark:bg-[#141311]/80"
            >
              <props.sideNav />
            </SheetContent>
          </Sheet>

          {props.header && <props.header />}
        </div>
        <div class="flex-1 overflow-auto max-w-screen">{props.children}</div>
      </div>
    </div>
  );
};
