import { useEffect } from 'react'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AppDateTimeField } from '@/components/date-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { heroSlideFormSchema, type HeroSlideFormValues } from '../schemas/hero.schema'
import { CURRENT_HERO_SLIDE_DEFAULTS } from '../lib/default-hero-content'
import { HeroLinkBuilder } from './HeroLinkBuilder'
import { HeroImageUploader } from './HeroImageUploader'
import { ColorField } from './ColorField'
import type { HeroSlideRow } from '../types/hero.types'

const DEFAULTS: HeroSlideFormValues = { ...CURRENT_HERO_SLIDE_DEFAULTS }

function rowToForm(slide: HeroSlideRow): HeroSlideFormValues {
  return {
    ...DEFAULTS,
    internal_name: slide.internal_name,
    eyebrow: slide.eyebrow ?? '',
    heading: slide.heading,
    highlight_text: slide.highlight_text ?? '',
    description: slide.description ?? '',
    offer_title: slide.offer_title ?? '',
    offer_subtitle: slide.offer_subtitle ?? '',
    discount_text: slide.discount_text ?? '',
    coupon_code: slide.coupon_code ?? '',
    primary_cta_label: slide.primary_cta_label,
    primary_cta_type: slide.primary_cta_type,
    primary_cta_config: slide.primary_cta_config ?? {},
    primary_cta_new_tab: slide.primary_cta_new_tab,
    secondary_cta_enabled: slide.secondary_cta_enabled,
    secondary_cta_label: slide.secondary_cta_label ?? '',
    secondary_cta_type: slide.secondary_cta_type ?? 'all_products',
    secondary_cta_config: slide.secondary_cta_config ?? {},
    secondary_cta_new_tab: slide.secondary_cta_new_tab,
    desktop_image_path: slide.desktop_image_path,
    tablet_image_path: slide.tablet_image_path ?? '',
    mobile_image_path: slide.mobile_image_path ?? '',
    image_alt: slide.image_alt ?? '',
    image_focal_x: slide.image_focal_x,
    image_focal_y: slide.image_focal_y,
    image_object_position:
      slide.image_object_position as HeroSlideFormValues['image_object_position'],
    overlay_opacity: slide.overlay_opacity,
    text_color: slide.text_color ?? '#FFFFFF',
    highlight_color: slide.highlight_color ?? '#F3D77C',
    button_bg_color: slide.button_bg_color ?? '#D4AF37',
    button_text_color: slide.button_text_color ?? '#2D070F',
    eyebrow_color: slide.eyebrow_color ?? slide.text_color ?? '#FFFFFF',
    heading_color: slide.heading_color ?? slide.text_color ?? '#FFFFFF',
    description_color: slide.description_color ?? slide.text_color ?? '#FFFFFF',
    layout_direction: slide.layout_direction,
    text_alignment: slide.text_alignment,
    theme_variant: slide.theme_variant,
    show_trust_points: slide.show_trust_points,
    show_floating_badges: slide.show_floating_badges,
    show_trending_products: slide.show_trending_products,
    trust_points: slide.trust_points ?? [],
    floating_badges: slide.floating_badges ?? [],
    status: slide.status,
    sort_order: slide.sort_order,
    starts_at: slide.starts_at ?? '',
    ends_at: slide.ends_at ?? '',
  }
}

interface HeroSlideFormProps {
  slide?: HeroSlideRow | null
  slideId?: string
  onSubmit: (values: HeroSlideFormValues) => Promise<void> | void
  submitting?: boolean
}

export function HeroSlideForm({ slide, slideId, onSubmit, submitting }: HeroSlideFormProps) {
  const form = useForm<HeroSlideFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(heroSlideFormSchema) as any,
    defaultValues: slide ? rowToForm(slide) : DEFAULTS,
  })

  useEffect(() => {
    if (slide) form.reset(rowToForm(slide))
  }, [slide, form])

  const values = form.watch()

  return (
    <FormProvider {...form}>
      <form
        className="space-y-8"
        onSubmit={form.handleSubmit(async (data) => {
          await onSubmit(data)
        })}
      >
        <section className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5">
          <h2 className="font-serif text-xl text-[var(--sf-ink)]">Slide details</h2>
          <p className="text-xs text-[var(--sf-muted)]">
            Matches the homepage hero: overlay text on the left of the banner image.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Internal name</Label>
              <Input
                className="mt-1"
                {...form.register('internal_name')}
                placeholder="Luxury Beauty Collection"
              />
              {form.formState.errors.internal_name && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.internal_name.message}
                </p>
              )}
            </div>
            <div>
              <Label>Alt text</Label>
              <Input
                className="mt-1"
                {...form.register('image_alt')}
                placeholder="Describe the banner for accessibility"
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5">
          <h2 className="font-serif text-xl text-[var(--sf-ink)]">Cover image</h2>
          <p className="text-xs text-[var(--sf-muted)]">
            Upload the hero banner photo. Overlay text and the button are added separately below.
            JPEG/PNG/WebP/AVIF, max 5MB.
          </p>
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <HeroImageUploader
                label="Desktop banner (required to publish)"
                hint="16:7 · recommended 1920×840"
                kind="desktop"
                slideId={slideId}
                path={values.desktop_image_path}
                onUploaded={(path) =>
                  form.setValue('desktop_image_path', path, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                onCleared={() =>
                  form.setValue('desktop_image_path', '', { shouldDirty: true })
                }
              />
              {form.formState.errors.desktop_image_path && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.desktop_image_path.message}
                </p>
              )}
            </div>
            <HeroImageUploader
              label="Mobile cover (optional)"
              hint="4:5 · recommended 900×1125"
              kind="mobile"
              slideId={slideId}
              path={values.mobile_image_path}
              onUploaded={(path) =>
                form.setValue('mobile_image_path', path, { shouldDirty: true })
              }
              onCleared={() => form.setValue('mobile_image_path', '', { shouldDirty: true })}
            />
            <div className="space-y-4">
              <div>
                <Label>Focal position</Label>
                <select
                  className="mt-1 w-full rounded-lg border border-[var(--sf-border)] px-3 py-2 text-sm"
                  {...form.register('image_object_position')}
                >
                  <option value="center">Center</option>
                  <option value="top">Top</option>
                  <option value="bottom">Bottom</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                  <option value="custom">Custom focal point</option>
                </select>
              </div>
              {values.image_object_position === 'custom' ? (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Focal X (%)</Label>
                    <Input type="number" className="mt-1" {...form.register('image_focal_x')} />
                  </div>
                  <div>
                    <Label>Focal Y (%)</Label>
                    <Input type="number" className="mt-1" {...form.register('image_focal_y')} />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5">
          <h2 className="font-serif text-xl text-[var(--sf-ink)]">Image click link</h2>
          <p className="text-xs text-[var(--sf-muted)]">
            Optional. When enabled, tapping the banner image (outside the button) opens this link.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.secondary_cta_enabled}
              onChange={(e) =>
                form.setValue('secondary_cta_enabled', e.target.checked, { shouldDirty: true })
              }
            />
            Make the whole image clickable
          </label>
          {values.secondary_cta_enabled ? <HeroLinkBuilder prefix="secondary" /> : null}
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5">
          <h2 className="font-serif text-xl text-[var(--sf-ink)]">Overlay text</h2>
          <p className="text-xs text-[var(--sf-muted)]">
            Details shown on the left of the image (eyebrow → brand → tagline → description).
          </p>
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Eyebrow / details line</Label>
                <Input
                  className="mt-1"
                  {...form.register('eyebrow')}
                  placeholder="Glamorous Gallery By"
                />
              </div>
              <ColorField
                label="Eyebrow / details line"
                value={values.eyebrow_color}
                onChange={(next) =>
                  form.setValue('eyebrow_color', next, { shouldDirty: true, shouldValidate: true })
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Brand / heading</Label>
                <Input className="mt-1" {...form.register('heading')} placeholder="MAHI" />
              </div>
              <ColorField
                label="Brand / heading"
                value={values.heading_color}
                onChange={(next) =>
                  form.setValue('heading_color', next, { shouldDirty: true, shouldValidate: true })
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Tagline</Label>
                <Input
                  className="mt-1"
                  {...form.register('highlight_text')}
                  placeholder="Luxury Beauty Collection"
                />
              </div>
              <ColorField
                label="Tagline"
                value={values.highlight_color}
                onChange={(next) =>
                  form.setValue('highlight_color', next, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Description</Label>
                <textarea
                  className="mt-1 min-h-[88px] w-full rounded-lg border border-[var(--sf-border)] px-3 py-2 text-sm"
                  {...form.register('description')}
                  placeholder="Premium Beauty, Skincare & Wellness Products for Your Everyday Elegance"
                />
              </div>
              <ColorField
                label="Description"
                value={values.description_color}
                onChange={(next) =>
                  form.setValue('description_color', next, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5">
          <h2 className="font-serif text-xl text-[var(--sf-ink)]">Button</h2>
          <p className="text-xs text-[var(--sf-muted)]">
            CTA on the overlay (e.g. Shop Now). Match colors to the banner image. Link is separate
            from the image click link.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Button label</Label>
              <Input
                className="mt-1"
                {...form.register('primary_cta_label')}
                placeholder="Shop Now"
              />
            </div>
            <ColorField
              label="Button label"
              value={values.button_text_color}
              onChange={(next) =>
                form.setValue('button_text_color', next, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            />
          </div>
          <ColorField
            label="Button"
            hint="Button background color"
            value={values.button_bg_color}
            onChange={(next) =>
              form.setValue('button_bg_color', next, { shouldDirty: true, shouldValidate: true })
            }
          />
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold shadow-sm"
            style={{
              background: `linear-gradient(135deg, ${values.button_bg_color}cc 0%, ${values.button_bg_color} 48%, ${values.button_bg_color}dd 100%)`,
              color: values.button_text_color,
            }}
          >
            {values.primary_cta_label?.trim() || 'Shop Now'} →
          </div>
          <HeroLinkBuilder prefix="primary" />
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--sf-border)] bg-white p-5">
          <h2 className="font-serif text-xl text-[var(--sf-ink)]">Publishing</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label>Status</Label>
              <select
                className="mt-1 w-full rounded-lg border border-[var(--sf-border)] px-3 py-2 text-sm"
                {...form.register('status')}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <Label>Sort order</Label>
              <Input type="number" className="mt-1" {...form.register('sort_order')} />
            </div>
            <div>
              <Label>Starts at</Label>
              <Controller
                control={form.control}
                name="starts_at"
                render={({ field }) => (
                  <AppDateTimeField
                    className="mt-1"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
            <div>
              <Label>Ends at</Label>
              <Controller
                control={form.control}
                name="ends_at"
                render={({ field }) => (
                  <AppDateTimeField
                    className="mt-1"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={submitting} className="rounded-full px-6">
            {submitting ? 'Saving…' : 'Save slide'}
          </Button>
          {form.formState.isDirty ? (
            <p className="self-center text-xs text-amber-600">Unsaved changes</p>
          ) : null}
        </div>
      </form>
    </FormProvider>
  )
}
