import {
    IdAttributePlugin,
    InputPathToUrlTransformPlugin,
    HtmlBasePlugin,
} from '@11ty/eleventy'
import pluginSyntaxHighlight from '@11ty/eleventy-plugin-syntaxhighlight'
import pluginNavigation from '@11ty/eleventy-navigation'
import { EleventyRenderPlugin } from '@11ty/eleventy'
import pluginFilters from './_config/filters.js'
import fontAwesomePlugin from "@11ty/font-awesome";
import rssPlugin from "@11ty/eleventy-plugin-rss";
import { PurgeCSS } from 'purgecss'
import * as fs from 'fs';
import CleanCSS from "clean-css";
import { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import htmlmin from "html-minifier-terser";
import { execSync } from "child_process";
import plainLanguage from './_config/plain-language.js'

/** @param {import("@11ty/eleventy").UserConfig} eleventyConfig */
export default async function (eleventyConfig) {
    // {% abbr %} and {% term %} shortcodes (WCAG 3.1.3, 3.1.4)
    eleventyConfig.addPlugin(plainLanguage)

    // Build gitignored content too (e.g. content/news/drafts/) - the
    // `drafts` preprocessor below is what keeps drafts out of production,
    // not .gitignore, which would otherwise stop the dev server from
    // rebuilding them on change.
    eleventyConfig.setUseGitIgnore(false);

    // Rebuild scripts/bundle.css from its sources before every build (and
    // every --serve rebuild), so editing public/css/scangov.css can never
    // serve a stale inlined <style> block again - the cssinliner transform
    // below reads bundle.css from disk, and previously required someone to
    // remember to run `npm run concat:css` by hand first.
    const { scripts: pkgScripts } = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
    eleventyConfig.on('eleventy.before', () => {
        execSync(pkgScripts['concat:css'], { stdio: 'inherit' });
    });
    eleventyConfig.addWatchTarget('public/css/*.css');

    eleventyConfig.addPlugin(fontAwesomePlugin);
    eleventyConfig.addPlugin(rssPlugin);
    // let audits = JSON.parse(fs.readFileSync('./_data/audits.json'))
    eleventyConfig.addPlugin(eleventyImageTransformPlugin);

    // Drafts, see also _data/eleventyDataSchema.js
    eleventyConfig.addPreprocessor('drafts', '*', (data, content) => {
        if (data.draft && process.env.ELEVENTY_RUN_MODE === 'build') {
            return false
        }
    })

    // Copy the contents of the `public` folder to the output folder
    // For example, `./public/css/` ends up in `_site/css/`
    eleventyConfig
        .addPassthroughCopy({
            './public/': '/',
            CNAME: 'CNAME',
        })
        .addPassthroughCopy('./content/feed/pretty-atom-feed.xsl')

    // Run Eleventy when these files change:
    // https://www.11ty.dev/docs/watch-serve/#add-your-own-watch-targets

    // Watch content images for the image pipeline.
    eleventyConfig.addWatchTarget('content/**/*.{svg,webp,png,jpeg}')

    // Per-page bundles, see https://github.com/11ty/eleventy-plugin-bundle
    // Adds the {% css %} paired shortcode
    eleventyConfig.addBundle('css', {
        toFileDirectory: 'dist',
    })
    // Adds the {% js %} paired shortcode
    eleventyConfig.addBundle('js', {
        toFileDirectory: 'dist',
    })

    // Official plugins
    eleventyConfig.addPlugin(pluginSyntaxHighlight, {
        preAttributes: { tabindex: 0 },
    })
    eleventyConfig.addPlugin(pluginNavigation)
    eleventyConfig.addPlugin(HtmlBasePlugin)
    eleventyConfig.addPlugin(InputPathToUrlTransformPlugin)

    // Filters
    eleventyConfig.addPlugin(pluginFilters)

    eleventyConfig.addPlugin(IdAttributePlugin, {
        // by default we use Eleventy’s built-in `slugify` filter:
        // slugify: eleventyConfig.getFilter("slugify"),
        // selector: "h1,h2,h3,h4,h5,h6", // default
    })

    eleventyConfig.addShortcode('currentBuildDate', () => {
        return new Date().toISOString()
    })

    // YouTube embed via lite-youtube-embed (public/js/lite-yt-embed.js,
    // public/css/lite-yt-embed.css): a poster image and a labelled play
    // button on load, YouTube's iframe only after the click. The page
    // therefore ships no third-party frame, cookies, or player script until
    // someone asks for the video, and accessibility audits see one button
    // instead of YouTube's player internals. The module script is emitted
    // next to every embed; browsers run a module URL once per page, so a
    // page with several videos loads it once. Wrapper classes are optional.
    //   {% youtube id, title, "mb-4 border" %}
    eleventyConfig.addShortcode('youtube', (id, title, classes = '') => {
        const attr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const wrapper = classes ? ` class="${attr(classes)}"` : '';
        return `<div${wrapper}><lite-youtube videoid="${attr(id)}" playlabel="Play: ${attr(title)}" params="modestbranding=1&amp;rel=0"></lite-youtube></div><script type="module" src="/js/lite-yt-embed.js"></script>`;
    });

    eleventyConfig.addShortcode('thisYear', () => {
        return new Date().getFullYear();
    })

    eleventyConfig.addFilter('standardFormatDate', (time) => {
        return new Date(time).toLocaleDateString('en-US', {
            timeZone: 'America/Los_Angeles',
        })
    })

    eleventyConfig.addFilter('dateFormat', (time) => {
        return new Date(time).toLocaleString('en-US', {
            timeZone: 'UTC',
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        });
    });

    eleventyConfig.addFilter('logger', (obj) => {
        console.log('logger output:', obj);
        return '';
    })

    eleventyConfig.addFilter('timeSort', (logs) => {
        if (logs) {
            return logs.sort((a, b) => b.time - a.time)
        }
        return []
    })

    eleventyConfig.addCollection("postsByDate", function(collectionApi) {
        return collectionApi.getFilteredByTag("posts").sort((a, b) => {
            const dateA = a.data.date ? new Date(a.data.date) : a.date;
            const dateB = b.data.date ? new Date(b.data.date) : b.date;
            return dateB - dateA; // newest first
        });
    });

    eleventyConfig.addPlugin(EleventyRenderPlugin)

    eleventyConfig.addFilter('encodeParameter', (param) => {
        return encodeURIComponent(param.trim());
    })

    eleventyConfig.addFilter('breakAllWords', (param) => {
        return param.replace(/\. +/g, ".<br>");
    })

    eleventyConfig.addFilter('numberFormat', (num) => {
        return Number(num).toLocaleString('en-US');
    })

    eleventyConfig.addFilter('sharesAny', (arr, other) => Array.isArray(arr) && arr.some((item) => other.includes(item)));

    eleventyConfig.addFilter('exclude', (arr, key, value) => {
        if (!arr) return [];
        return arr.filter(item => item[key] !== value);
    })
    

    eleventyConfig.addFilter("cssmin", function (code) {
		return new CleanCSS({}).minify(code).styles;
	});

    eleventyConfig.addTransform("cssinliner", async function (content) {
		if ((this.page.outputPath || "").endsWith(".html")) {

            const purgeCSSResults = await new PurgeCSS().purge({
                content: [
                    {
                        raw: content,
                        extension: 'html' // Indicate the content type
                    },
                    // Markup built entirely in JS via innerHTML (e.g. public/js/scan-check.js's
                    // results markup - alerts, tables, buttons) never appears in a page's static
                    // HTML, so PurgeCSS strips its CSS as "unused" even though JS injects it at
                    // runtime. Scanning the JS source directly catches literal classes/tags
                    // (table, th, caption, etc.) without hand-listing every one.
                    'public/js/*.js',
                ],
                css: ['scripts/bundle.css'],
                // Classes built via template-literal interpolation (e.g. `alert-${verdictClass}`)
                // aren't literal text PurgeCSS can find even in the JS source above, since the
                // real class name only exists at runtime. Safelist those patterns explicitly.
                safelist: [/^alert-/, /^text-bg-/, /^fa-/, /^btn-/, 'font-monospace', 'alert-heading', 'border'],
            })

            // bundle.css's Font Awesome @font-face rules use paths relative to its
            // original location (public/assets/font-awesome/css/all.css), e.g.
            // url(../webfonts/fa-solid-900.woff2). Once inlined into a page's <style>
            // tag, relative url()s resolve against the page's own URL instead, which
            // 404s on every page except one at exactly the right nesting depth. Icons
            // present in the static HTML get pre-rendered to <svg> at build time (via
            // the font-awesome eleventy plugin) so they never hit this, but any icon
            // added client-side via JS (e.g. public/js/scan-check.js) stays a plain
            // <i> tag relying on the actual webfont file, so the path must be absolute.
            let purgedCSS = purgeCSSResults[0].css.replaceAll(
                '../webfonts/',
                '/assets/font-awesome/webfonts/'
            );

            let minifiedCSS = new CleanCSS({}).minify(purgedCSS).styles;
			return content.replace('<!--put inlined css here-->',`<style>${minifiedCSS}</style>`);
		}

		// If not an HTML output, return content as-is
		return content;
	});

    eleventyConfig.addTransform("htmlmin", async function (content) {
		if ((this.page.outputPath || "").endsWith(".html")) {

			let minified = htmlmin.minify(content, {
				useShortDoctype: true,
				removeComments: true,
				collapseWhitespace: true,
			});

			return minified;
		}

		// If not an HTML output, return content as-is
		return content;
	});

    // Features to make your build faster (when you need them)

    // If your passthrough copy gets heavy and cumbersome, add this line
    // to emulate the file copy on the dev server. Learn more:
    // https://www.11ty.dev/docs/copy/#emulate-passthrough-copy-during-serve

    // eleventyConfig.setServerPassthroughCopyBehavior("passthrough");    
}

export const config = {
    // Control which files Eleventy will process
    // e.g.: *.md, *.njk, *.html, *.liquid
    templateFormats: ['md', 'njk', 'html', 'liquid', '11ty.js'],

    // Pre-process *.md files with: (default: `liquid`)
    markdownTemplateEngine: 'njk',

    // Pre-process *.html files with: (default: `liquid`)
    htmlTemplateEngine: 'njk',

    // These are all optional:
    dir: {
        input: 'content', // default: "."
        includes: '../_includes', // default: "_includes" (`input` relative)
        data: '../_data', // default: "_data" (`input` relative)
        output: '_site',
    },
}
