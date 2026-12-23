import type { ReactNode } from 'react';
import { ParentPageLink } from '../../ui/pageNavigation';
import { Icon } from '../../ui/Icon';

export function SettingsHeader({ title, back = '/mine', action }: {
  title: string; back?: string; parent?: string; action?: ReactNode;
}) {
  return <header className="appbar settings-back">
    <ParentPageLink className="iconbtn" to={back} aria-label="返回" data-page-back><Icon name="back" size={18} /></ParentPageLink>
    <div className="grow">{title && <div className="title settings-title">{title}</div>}</div>
    {action}
  </header>;
}

export function SettingsPage({ title, back, parent, className = '', children }: {
  title: string; back?: string; parent?: string; className?: string; children: ReactNode;
}) {
  return <>
    <SettingsHeader title={title} back={back} parent={parent} />
    <div className={'page no-nav settings-detail ' + className}>{children}</div>
  </>;
}
