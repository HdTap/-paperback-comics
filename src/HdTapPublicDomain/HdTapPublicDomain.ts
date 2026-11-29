import {
    Chapter,
    ChapterDetails,
    ChapterProviding,
    ContentRating,
    MangaProviding,
    HomePageSectionsProviding,
    HomeSection,
    HomeSectionType,
    PagedResults,
    SearchRequest,
    SearchResultsProviding,
    SourceInfo,
    Source,
    SourceIntents,
    SourceManga,
    PartialSourceManga,
} from "@paperback/types";

const API = "https://archive.org";
const PUBLIC_DOMAIN_LICENSES = [
    "http://creativecommons.org/publicdomain/mark/1.0/",
    "https://creativecommons.org/publicdomain/mark/1.0/",
    "http://creativecommons.org/publicdomain/zero/1.0/",
    "https://creativecommons.org/publicdomain/zero/1.0/",
];

type ArchiveDoc = {
    identifier: string;
    title?: string;
    creator?: string | string[];
    date?: string;
    description?: string | string[];
    licenseurl?: string;
};

type ArchiveMetadata = {
    metadata?: {
        identifier?: string;
        title?: string | string[];
        creator?: string | string[];
        date?: string;
        description?: string | string[];
        licenseurl?: string;
    };
    files?: Array<{ name: string; source?: string; format?: string }>;
};

function first(value?: string | string[]): string {
    if (Array.isArray(value)) return value.find((part) => !!part)?.trim() ?? "";
    return value?.trim() ?? "";
}

function cleanDescription(value?: string | string[]): string {
    return first(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function isApprovedLicense(value?: string): boolean {
    return !!value && PUBLIC_DOMAIN_LICENSES.includes(value.trim().toLowerCase());
}

function pageImage(name: string): boolean {
    return /\.(jpe?g|png|gif)$/i.test(name)
        && !/(thumb|thumbnail|cover_small|_files\.xml|\.thumb\.)/i.test(name)
        && !name.startsWith("__");
}

export const HdTapPublicDomainInfo: SourceInfo = {
    version: "1.0.1",
    name: "HdTap Public Domain Comics",
    description: "Search and read comics explicitly marked Public Domain or CC0 in the Internet Archive.",
    author: "HdTap",
    icon: "icon.png",
    contentRating: ContentRating.MATURE,
    websiteBaseURL: "https://archive.org",
    intents: SourceIntents.MANGA_CHAPTERS | SourceIntents.HOMEPAGE_SECTIONS,
    sourceTags: [],
};

export class HdTapPublicDomainComics extends Source implements MangaProviding, ChapterProviding, SearchResultsProviding, HomePageSectionsProviding {
    stateManager = App.createSourceStateManager();
    requestManager = App.createRequestManager({
        requestsPerSecond: 2,
        requestTimeout: 30000,
    });

    private async getJson<T>(url: string): Promise<T> {
        const request = App.createRequest({
            url,
            method: "GET",
            headers: { Accept: "application/json" },
        });
        const response = await this.requestManager.schedule(request, 1);
        return JSON.parse(response.data as string) as T;
    }

    private async getItem(identifier: string): Promise<ArchiveMetadata> {
        return this.getJson<ArchiveMetadata>(`${API}/metadata/${encodeURIComponent(identifier)}`);
    }

    private async getArchiveResults(sort: string): Promise<PartialSourceManga[]> {
        const licenseQuery = "(licenseurl:http*publicdomain* OR licenseurl:http*zero*)";
        const params = new URLSearchParams({
            q: `${licenseQuery} AND (mediatype:texts OR mediatype:image)`,
            "fl[]": "identifier,title,creator,date,description,licenseurl",
            rows: "12",
            output: "json",
            "sort[]": sort,
        });
        const data = await this.getJson<{ response?: { docs?: ArchiveDoc[] } }>(
            `${API}/advancedsearch.php?${params.toString()}`
        );
        return (data.response?.docs ?? [])
            .filter((doc) => !!doc.identifier && isApprovedLicense(doc.licenseurl))
            .map((doc) => App.createPartialSourceManga({
                mangaId: doc.identifier,
                title: first(doc.title) || doc.identifier,
                image: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
                subtitle: [first(doc.creator), doc.date].filter(Boolean).join(" • "),
            }));
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const sections = [
            {
                id: "popular",
                title: "Popular Public-Domain Comics",
                sort: "downloads desc",
            },
            {
                id: "recent",
                title: "Recently Added Public-Domain Comics",
                sort: "publicdate desc",
            },
        ];
        for (const item of sections) {
            const section = App.createHomeSection({
                id: item.id,
                title: item.title,
                containsMoreItems: false,
                type: HomeSectionType.singleRowNormal,
                items: await this.getArchiveResults(item.sort),
            });
            sectionCallback(section);
        }
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        const page = Math.max(1, Number(metadata?.page ?? 1));
        const searchText = (query.title ?? "").trim();
        const escaped = searchText.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        // Internet Archive's documented license search uses wildcard terms,
        // not exact quoted license URLs. Keep the exact allowlist check below
        // as the final rights filter.
        const licenseQuery = "(licenseurl:http*publicdomain* OR licenseurl:http*zero*)";
        const queryText = searchText
            ? `${licenseQuery} AND (mediatype:texts OR mediatype:image) AND title:"${escaped}"`
            : `${licenseQuery} AND (mediatype:texts OR mediatype:image)`;
        const params = new URLSearchParams({
            q: queryText,
            "fl[]": "identifier,title,creator,date,description,licenseurl",
            rows: "30",
            page: String(page),
            output: "json",
        });
        const data = await this.getJson<{ response?: { docs?: ArchiveDoc[]; numFound?: number } }>(
            `${API}/advancedsearch.php?${params.toString()}`
        );
        const docs = data.response?.docs ?? [];
        const results: PartialSourceManga[] = docs
            .filter((doc) => !!doc.identifier && isApprovedLicense(doc.licenseurl))
            .map((doc) => App.createPartialSourceManga({
                mangaId: doc.identifier,
                title: first(doc.title) || doc.identifier,
                image: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
                subtitle: [first(doc.creator), doc.date].filter(Boolean).join(" • "),
            }));

        const total = Number(data.response?.numFound ?? 0);
        return App.createPagedResults({
            results,
            metadata: page * 30 < total ? { page: page + 1 } : undefined,
        });
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const item = await this.getItem(mangaId);
        const meta = item.metadata ?? {};
        if (!isApprovedLicense(meta.licenseurl)) {
            throw new Error("This item is not explicitly marked Public Domain or CC0. It cannot be opened by this source.");
        }
        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [first(meta.title) || mangaId],
                image: `https://archive.org/services/img/${encodeURIComponent(mangaId)}`,
                desc: cleanDescription(meta.description) || "Public-domain or CC0 comic hosted by the Internet Archive.",
                author: first(meta.creator),
                status: "COMPLETED",
                rating: 0,
                tags: [],
                hentai: false,
            }),
        });
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const item = await this.getItem(mangaId);
        if (!isApprovedLicense(item.metadata?.licenseurl)) {
            throw new Error("This item is not explicitly marked Public Domain or CC0.");
        }
        return [
            App.createChapter({
                id: "complete",
                chapNum: 1,
                name: "Complete comic",
                volume: 1,
                time: new Date(item.metadata?.date ?? "1900-01-01"),
                langCode: "🇬🇧",
            }),
        ];
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        if (chapterId !== "complete") throw new Error("Unknown chapter.");
        const item = await this.getItem(mangaId);
        if (!isApprovedLicense(item.metadata?.licenseurl)) {
            throw new Error("This item is not explicitly marked Public Domain or CC0.");
        }
        const pages = (item.files ?? [])
            .map((file) => file.name)
            .filter(pageImage)
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
            .map((name) => `${API}/download/${encodeURIComponent(mangaId)}/${name.split("/").map(encodeURIComponent).join("/")}`);

        if (pages.length === 0) {
            throw new Error("No individual JPG, PNG, or GIF page images were found for this Internet Archive item. PDF-only and JP2-only scans are not supported yet.");
        }
        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }

    getMangaShareUrl(mangaId: string): string {
        return `https://archive.org/details/${encodeURIComponent(mangaId)}`;
    }
}
