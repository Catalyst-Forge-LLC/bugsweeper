import { defineFilepressConfig } from 'getfilepress';

const github = 'https://github.com/Catalyst-Forge-LLC/bugsweeper';

export default defineFilepressConfig({
	title: 'BugSweeper',
	description:
		'Local-first two-stage bug sweeper for code already on disk. A Node engine proposes findings, a skeptic tries to disprove them, and a SvelteKit UI reads the run files.',
	tagline: 'Catch real bugs with a local model that checks its own work.',
	lede: 'CLI plus a read-only local UI. The model endpoint is yours.',
	url: 'https://bugsweeper.dev',
	author: 'Catalyst Forge LLC',
	logo: null,
	ogImage: '/og.png',
	homePage: 'home',
	nav: [
		{ label: 'About', href: '/about' },
		{ label: 'GitHub', href: github, icon: 'github' }
	],
	footerLinks: [
		{ label: 'See the rest of the Catalyst Forge shelf.', href: 'https://catalystforge.com/tools/' },
		{ label: 'About', href: '/about' },
		{ label: 'GitHub', href: github, icon: 'github' }
	],
	topics: []
});
