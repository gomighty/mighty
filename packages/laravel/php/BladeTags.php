<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Closure;
use Illuminate\Support\Str;
use Illuminate\View\Compilers\ComponentTagCompiler;
use Illuminate\View\ComponentSlot;
use InvalidArgumentException;

final class BladeTags extends ComponentTagCompiler
{
    private const TAG = <<<'REGEX'
~<(/?)mighty:([\w.-]+)((?:"[^"]*"|'[^']*'|[^'"<>])*?)(/?)>~
REGEX;

    public function compile(string $value): string
    {
        return preg_replace_callback(self::TAG, function (array $match): string {
            [, $closing, $name, $source, $selfClosing] = $match;
            if ($closing) {
                return $name === 'slot' ? '<?php $__env->endSlot(); ?>' : '<?php echo $__env->renderComponent(); ?>';
            }
            /** @var array<string,string> $attributes */
            $attributes = $this->getAttributesFromAttributeString($source);
            if ($name === 'slot') {
                $slot = $attributes['name'] ?? throw new InvalidArgumentException('A Mighty slot requires a name.');

                return '<?php $__env->slot("mighty:".('.$slot.')); '.($selfClosing ? '$__env->endSlot();' : '').' ?>';
            }

            $page = var_export(str_replace('.', '/', $name), true);
            if ($name === 'dynamic-page') {
                $page = $attributes['is'] ?? throw new InvalidArgumentException('A dynamic Mighty page requires is.');
                unset($attributes['is']);
            }

            $props = [];
            foreach ($attributes as $key => $expression) {
                $prop = Str::startsWith($key, ['data-', 'aria-']) || ! str_contains($key, '-') ? $key : Str::camel($key);
                $props[$prop] = $expression;
            }
            $data = '['.$this->attributesToString($props, false).']';
            if ($selfClosing) {
                return "<?php echo mighty()->partial($page, $data)->toHtml(); ?>";
            }

            return '<?php $__env->startComponent(\\Mighty\\Laravel\\BladeTags::widget('.$page.', '.$data.')); ?>';
        }, $value) ?? throw new InvalidArgumentException(preg_last_error_msg());
    }

    /**
     * @param  array<string,mixed>  $props
     * @return Closure(array{__laravel_slots:array<string,ComponentSlot>}):MightyPartial
     */
    public static function widget(string $page, array $props): Closure
    {
        return static function (array $data) use ($page, $props): MightyPartial {
            /** @var array<string,ComponentSlot> $captured */
            $captured = $data['__laravel_slots'];
            $slots = [];
            foreach ($captured as $key => $slot) {
                if ($key === '__default') {
                    if (! $slot->isEmpty() || count($captured) === 1) {
                        $slots['default'] = $slot;
                    }
                } else {
                    $slots[Str::after($key, 'mighty:')] = $slot;
                }
            }

            return mighty()->partial($page, $props, $slots);
        };
    }
}
