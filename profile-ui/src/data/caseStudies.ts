import { workProjects } from "./workProjects";

// Contributions are owner/resume-reported; public sources verify context only.
const stories: (Omit<CaseStudy, "technologies"> & {
  technologies?: string[];
})[] = [
  {
    id: "application-modernization",
    slug: "enterprise-application-modernization",
    name: "Enterprise application modernization",
    preview:
      "Built a shared React component library and Storybook documentation from scratch for reuse across multiple applications.",
    organization: "Fifth Third Bank",
    role: "Senior Software Engineer III",
    summary:
      "Modernizing banking operations interfaces and building shared UI tools for application teams.",
    problem:
      "Modernizing an application is more than replacing screens. The business needs usable data interfaces. Engineering teams need shared components, repeatable quality checks and clear delivery guidance. My work covers both.",
    contribution:
      "I build React and TypeScript interfaces and work on Java/Spring Boot integration. I built a shared React component library and its Storybook documentation from scratch, for reuse across multiple applications. The library includes data tables with filtering, inline editing and configurable columns. I also contribute reporting, spreadsheet export, document editing and account interfaces. I improve automated tests, code-quality checks and container packaging, and I develop release tooling and engineering documentation that support test execution, review and consistent delivery.",
    outcome:
      "I contributed a reusable component library with Storybook documentation for multiple applications, business application interfaces, automated checks and release-support tooling. The work is ongoing: more application modernization and more reusable engineering foundations.",
    flow: ["Requirements", "Web application", "Review and iteration"],
    flowNote:
      "Conceptual development workflow; not a production architecture diagram.",
  },
  {
    id: "quality-inspection",
    slug: "produce-specifications-inspections",
    name: "Produce specifications and inspections",
    preview:
      "Led React and Next.js interface development for produce specifications and produce quality inspection workflows.",
    organization: "Kroger",
    role: "Technical Lead · UI",
    summary:
      "Web interfaces for produce specifications and produce quality inspections.",
    problem:
      "Produce inspection workflows need accessible product specifications and quality information. My job was to bring those details into web interfaces that support the inspections.",
    contribution:
      "I led UI development with React, Next.js and TypeScript, integrated Java services, and guided the team on UI development and usability.",
    outcome:
      "I delivered interfaces for produce specifications and quality inspection workflows, used Dynatrace to investigate performance, and mentored the team on UI/UX principles and architecture.",
    flow: [
      "Produce specifications",
      "Produce inspection",
      "Inspection details",
    ],
    flowNote:
      "Conceptual user workflow; not a production infrastructure diagram.",
  },
  {
    id: "workforce-modernization",
    slug: "employee-timekeeping-leave",
    name: "Employee timekeeping and leave",
    preview:
      "Led a React redesign of employee timekeeping interfaces, translated business requirements, and trained the team while supporting production operations.",
    organization: "FISA-OPA",
    role: "Senior Software Engineer",
    summary: "Modernizing employee timekeeping and leave interfaces.",
    problem:
      "The timekeeping workflows needed a modern UI, while still meeting existing business requirements and supporting production operations.",
    contribution:
      "Alongside other payroll-related projects at FISA-OPA, I led a React UI redesign for timekeeping workflows. I analyzed requirements with business teams, integrated RESTful APIs and trained the UI team on React and Sencha. I worked with UX designers on layouts and considered user accessibility in release planning.",
    outcome:
      "I developed React interfaces, supported the team with training and post-release maintenance, and kept working with business teams to resolve production issues.",
    flow: [
      "Employee time and leave",
      "Responsive React interface",
      "Time and leave workflows",
    ],
    flowNote:
      "Conceptual timekeeping workflow; not a production architecture diagram.",
  },
  {
    id: "ecommerce-shopify-vue",
    slug: "retail-ecommerce-storefront",
    name: "Retail eCommerce storefront",
    preview:
      "Directed storefront development from account to checkout, built reusable Vue components, and trained the team on Vue and Liquid.",
    organization: "ICF Next Global",
    role: "Lead Frontend Developer",
    summary: "Connecting a retail storefront from discovery to checkout.",
    problem:
      "A retail client needed an eCommerce experience with consistent account, product, cart and checkout pages, plus reusable components for ongoing development.",
    contribution:
      "I directed storefront development with Shopify Liquid and Vue 3. I built core shopping and account pages, connected Shopify REST APIs for dynamic content and trained the team on Liquid and Vue.",
    outcome:
      "I delivered core eCommerce journeys with reusable Vue components and Shopify integration, giving the team a shared component approach.",
    flow: ["Product discovery", "Product & cart", "Shopify checkout"],
    flowNote:
      "Conceptual shopping journey; this is not a screenshot of the client site.",
  },
  {
    id: "business-web-applications",
    slug: "business-commerce-web-applications",
    name: "Business and commerce web applications",
    preview:
      "Built web interfaces, integrated Java APIs, and contributed automated tests across client applications.",
    organization: "Earth7 Consulting LLC",
    role: "Frontend Developer",
    summary:
      "Interfaces and Java API integration for business and commerce applications.",
    problem:
      "The client work covered business and commerce interfaces, service integration and testing.",
    contribution:
      "I developed interfaces with JSF and AngularJS, implemented JAX-RS APIs and contributed JUnit and Cucumber tests. I worked with business analysts and release teams on requirements and delivery.",
    outcome:
      "I contributed application interfaces, API integrations, automated tests and post-implementation support.",
    flow: ["Business requirements", "Interface and API", "Testing and support"],
    flowNote:
      "Conceptual development workflow; no client system details are shown.",
  },
  {
    id: "this-site",
    slug: "this-site",
    name: "This portfolio: an admin, CMS and publishing pipeline on a $0 budget",
    preview:
      "How this site is built: a static front end, a small Cloud Run API, a block CMS, and a publishing pipeline that runs for $0 a month.",
    organization: "Personal project",
    role: "Designer and developer",
    summary:
      "The portfolio you are reading, and the admin console and publishing pipeline behind it.",
    problem:
      "A portfolio should load fast and stay cheap. I also wanted to edit its content without touching code, keep the editor private, and know a change was safe before it went live.",
    contribution:
      "I built the static front end, a Java/Spring Boot API on Cloud Run, a block-based content editor on a schema registry, and the admin console. Publishing runs through a GitHub dispatch, so every release uses the same build and checks. Sign-in uses Auth0 with MFA and role-based access. Data sits in Supabase behind row-level security. Public forms are protected by Turnstile.",
    outcome:
      "Content goes from the editor to the live site through one pipeline, and the infrastructure costs nothing per month. Several hundred automated backend, UI and end-to-end tests run on every change, and Lighthouse CI gates the build.",
    flow: ["Block editor", "Publish via GitHub", "Static site"],
    flowNote: "Conceptual publishing flow; not a full architecture diagram.",
    technologies: [
      "React",
      "TypeScript",
      "Java",
      "Spring Boot",
      "Supabase",
      "Auth0",
      "Cloud Run",
      "GitHub Actions",
      "Playwright",
    ],
    decisions: [
      {
        context:
          "Most pages are the same for every visitor and are read on first load.",
        options:
          "Render every page on the server, or prebuild the pages and keep a small API for the rest.",
        choice: "Static site, with an API only where state is needed",
        tradeoff:
          "Publishing needs a build step. The API only handles résumé access, the signed-in account and the admin console.",
      },
      {
        context:
          "Page copy and case studies needed to be editable without a code change.",
        options:
          "Keep content in code, use a hosted CMS, or build a block editor on my own schema registry.",
        choice: "A block CMS with a schema registry",
        tradeoff:
          "I maintain the schemas and the editor myself, but content stays in one validated shape.",
      },
      {
        context:
          "An edit should reach the live site without giving the console deploy credentials.",
        options:
          "Deploy straight from the API, or have the API ask GitHub to run the existing build.",
        choice: "Publish through a GitHub dispatch",
        tradeoff:
          "A release takes as long as the pipeline, but every one passes the same checks.",
      },
      {
        context:
          "The admin console and the résumé area need real sign-in, and I did not want to store passwords.",
        options: "Write my own authentication, or use Auth0.",
        choice: "Auth0 with MFA and role-based access",
        tradeoff:
          "Sign-in depends on a third party, in exchange for never holding credentials.",
      },
      {
        context:
          "Stored content and messages should be protected even if an API check is missed.",
        options: "Enforce access only in the API, or also in the database.",
        choice: "Supabase with row-level security",
        tradeoff:
          "Access rules live in the database, so they have to be tested rather than assumed.",
      },
      {
        context: "Public forms attract automated submissions.",
        options: "A visible CAPTCHA, or an invisible challenge.",
        choice: "Turnstile on public forms",
        tradeoff: "It adds a third-party script to those pages.",
      },
    ],
    lessons: [
      "I started with the whole site's content in one JSON blob and later rebuilt it as separate blocks, one per item. I would start with blocks.",
      "I built three visual themes and then retired one. I would ship one strong default first and add options once someone needed them.",
      "I added branch protection and error monitoring late. I would turn both on from day one.",
    ],
    metrics: [
      { label: "Infrastructure cost", after: "$0 per month" },
      {
        label: "Automated tests",
        after: "Backend, UI and end-to-end suites on every change",
      },
      {
        label: "Performance and accessibility",
        after: "Gated by Lighthouse CI",
      },
    ],
  },
];

export interface CaseStudy {
  id: string;
  slug?: string;
  name: string;
  preview: string;
  organization: string;
  role: string;
  summary: string;
  problem: string;
  contribution: string;
  outcome: string;
  flow: string[];
  flowNote: string;
  technologies: string[];
  /** Optional decision records: shown on the project page only when present. */
  decisions?: {
    context: string;
    options: string;
    choice: string;
    tradeoff: string;
  }[];
  /** Optional shareable figures. */
  metrics?: { label: string; before?: string; after?: string }[];
  /** Optional hindsight: one sentence per thing I would do differently. */
  lessons?: string[];
  /** Optional sanitized diagram or screenshot. */
  artifact?: { title: string; url: string; alt?: string };
}

export const caseStudies: CaseStudy[] = stories.map((story) => ({
  ...story,
  technologies:
    story.technologies ??
    workProjects.find((project) => project.id === story.id)?.technologies ??
    [],
}));
